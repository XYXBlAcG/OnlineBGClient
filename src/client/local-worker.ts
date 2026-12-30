import { RemoteComputePorts, type SearchHostFailure } from "./compute-ports";
import {
  ComputeFailure,
  computeDiagnostic,
} from "../domain/compute-diagnostics";
import { ClientStore } from "./storage";
import { Room } from "../domain/room";
import { Gateway } from "../domain/gateway";
import { ComputePool, SearchCoordinator } from "../domain/compute";
import { computeThreads } from "../domain/performance";
import { commandSchema, type Response } from "../domain/protocol";

const gateway = new Gateway();
const store = new ClientStore();
let serial = Promise.resolve();
// A failed write or a stale AI move must not poison the next command.
function enqueue(task: () => Promise<void>) {
  serial = serial.then(task).catch((error) => {
    send({ type: "error", message: error instanceof Error ? error.message : String(error) });
  });
}
let saveFailed = false;
let mineWritePending = false;
const cores = navigator.hardwareConcurrency || 2;
const remote = new RemoteComputePorts((message, transfer) =>
  postMessage(message, transfer || []),
);
const pool = new ComputePool(() => remote.create(), Math.min(32, cores));
const compute = new SearchCoordinator(pool);
let pending:
  { room: string; version: number; controller: AbortController } | undefined;
let session: { room: string; token: string } | undefined;
let tokens: string[] = [];
let failedVersion = -1;
const persistedRuns = new Map<string, import("../domain/room").RoomArchive>();
const send = (response: Response) => postMessage(response);
const publish = async () => {
  if (session) {
    const room = gateway.rooms.get(session.room)!;
    gateway.rememberRun(room);
    if (room.state?.kind === "expedition" && room.engine.finished(room.state))
      await store.abandonRun(room.state.view.runId);
    for (const [id, archive] of gateway.runs)
      if (persistedRuns.get(id) !== archive) {
        await store.saveRun(id, {
          room: archive,
          tokens,
          token: archive.host?.token ?? archive.seats[0].token!,
        });
        persistedRuns.set(id, archive);
      }
    send({ type: "snapshot", snapshot: room.snapshot(session.token) });
    // IndexedDB starts transactions in order. Coalesce live ticks when storage
    // falls behind, but always persist pauses, transitions and the final state.
    const live = room.state?.kind === "miner" && room.state.view.phase === "live" && !room.paused;
    if (live && mineWritePending) return;
    const write = store.saveLocal({ room: room.export(), tokens, token: session.token })
      .then(() => { saveFailed = false; })
      .catch(() => {
        if (!saveFailed) send({ type: "error", message: "本地存档写入失败，仍可继续游戏。请检查可用存储空间。" });
        saveFailed = true;
      });
    if (live) {
      mineWritePending = true;
      void write.finally(() => { mineWritePending = false; });
    } else {
      await write;
    }
  }
};

onmessage = (event: MessageEvent<unknown>) => {
  if ((event.data as SearchHostFailure).type === "search-error") {
    const failure = event.data as SearchHostFailure;
    remote.fail(failure.id, failure.diagnostic);
    return;
  }
  enqueue(async () => {
    try {
      const command = commandSchema.parse(event.data);
      if (
        command.type === "create" &&
        command.hostOnly &&
        command.config.humans > 0
      )
        throw new Error("仅服务模式需要联机房间");
      if (command.type === "restore-local") {
        const saved = await store.local();
        if (!saved) throw new Error("没有本地存档");
        failedVersion = -1;
        const room = Room.restore(saved.room);
        gateway.rooms.set(room.id, room);
        tokens = saved.tokens;
        for (const token of tokens) room.claim("", token);
        session = { room: room.id, token: saved.token };
        send({ type: "session", ...session, localTokens: tokens });
        await publish();
        return;
      }
      if (
        command.type !== "create" &&
        command.type !== "join" &&
        tokens.includes(command.token) &&
        session
      )
        session.token = command.token;
      if (command.type === "ai-run" && command.enabled) failedVersion = -1;
      if (command.type === "chat-image") {
        if (!session || !tokens.includes(command.token))
          throw new Error("房间身份无效");
        const image = await store.image(session.room, command.attachment.id);
        if (
          !image ||
          JSON.stringify(image.image) !== JSON.stringify(command.attachment)
        )
          throw new Error("图片尚未上传或已清理");
      }
      if (command.type === "restore-run" || command.type === "abandon-run") {
        const saved = await store.run(command.run);
        if (!saved) throw new Error("远征存档不存在");
        gateway.runs.set(command.run, saved.room);
        tokens = saved.tokens;
      }
      const result = gateway.handle(command, session);
      if (result.response?.type === "run-abandoned") {
        await store.abandonRun(result.response.run);
        send(result.response);
        return;
      }
      for (const [id, archive] of gateway.runs)
        if (persistedRuns.get(id) !== archive) {
          await store.saveRun(id, {
            room: archive,
            tokens: archive.seats.flatMap((s) => (s.token ? [s.token] : [])),
            token: archive.host?.token ?? archive.seats[0].token!,
          });
          persistedRuns.set(id, archive);
        }
      if (command.type === "restore-run") {
        failedVersion = -1;
        const room = gateway.rooms.get(result.session.room)!;
        tokens = [result.session.token];
        for (let i = 1; i < room.config.humans; i++) {
          const token = room.claim(`玩家 ${i + 1}`);
          room.setReady(token, true);
          tokens.push(token);
        }
        send({ type: "session", ...result.session, localTokens: tokens });
      }
      if (["end", "game", "close", "leave"].includes(command.type)) {
        pending?.controller.abort();
        pending = undefined;
        pool.reset();
      }
      session = result.session;
      if (command.type === "interaction") {
        if (result.response) send(result.response);
        return;
      }
      if (command.type === "create") {
        failedVersion = -1;
        const room = gateway.rooms.get(session.room)!;
        tokens = [session.token];
        for (let index = 1; index < command.config.humans; index++) {
          const token = room.claim(`玩家 ${index + 1}`);
          room.setReady(token, true);
          tokens.push(token);
        }
        send({ type: "session", ...session, localTokens: tokens });
      }
      if (command.type === "game") {
        const room = gateway.rooms.get(session.room)!;
        tokens = tokens.filter(
          (token) =>
            room.host?.token === token ||
            room.seats.some((seat) => seat.token === token),
        );
        for (let index = 0; index < room.seats.length; index++) {
          const seat = room.seats[index];
          if (seat.difficulty) continue;
          if (!seat.token) tokens.push(room.claim(`玩家 ${index + 1}`));
          room.setReady(room.seats[index].token!, true);
        }
        send({ type: "session", ...session, localTokens: tokens });
      }
      if (command.type === "seat" && command.config.type === "human") {
        const room = gateway.rooms.get(session.room)!;
        const token = room.claim(`玩家 ${command.index + 1}`);
        room.setReady(token, true);
        tokens.push(token);
        send({ type: "session", ...session, localTokens: tokens });
      }
      if (
        result.response?.type === "closed" ||
        result.response?.type === "left"
      ) {
        if (session) await store.expireImages(session.room);
        session = undefined;
        await store.clearLocal();
        send(result.response);
        return;
      }
      await publish();
      if (command.type !== "create" && result.response) send(result.response);
    } catch (error) {
      send({
        type: "error",
        message: error instanceof Error ? error.message : "无法执行操作",
      });
      await publish();
    }
  });
};

setInterval(() => {
  enqueue(async () => {
    if (pending) {
      const room = gateway.rooms.get(pending.room);
      if (
        !session ||
        !room ||
        (room.version !== pending.version && !room.acceptsLateActions()) ||
        room.paused ||
        !room.aiRequest({ checkMinerAim: false })
      ) {
        pending.controller.abort();
        pending = undefined;
      }
    }
    if (!session) return;
    const room = gateway.rooms.get(session.room)!;
    try {
      const committed = room.commitIfDue();
      const changed = room.resolveIfDue() || committed;
      if (room.tickParty() || changed) await publish();
      if (pending) return;
      const request = room.aiRequest();
      if (!request || request.version === failedVersion) return;
      const active = {
        room: room.id,
        version: request.version,
        controller: new AbortController(),
      };
      pending = active;
      void compute
        .decide(
          request,
          computeThreads(room.config.performance, cores),
          active.controller.signal,
          (progress) => {
            if (
              pending === active &&
              session?.room === room.id &&
              room.updateComputation(request.actor, request.version, progress)
            )
              send({
                type: "snapshot",
                snapshot: room.snapshot(session.token),
              });
          },
        )
        .then((result) => {
          enqueue(async () => {
            if (
              session?.room === room.id &&
              room.queueDecision(request.driver === "llm" ? { ...result, source: "search-fallback", fallbackReason: "unconfigured" } : { ...result, source: "search" }, request.version)
            ) {
              room.commitIfDue();
              await publish();
            }
          });
        })
        .catch((error) => {
          if (active.controller.signal.aborted) return;
          active.controller.abort();
          failedVersion = request.version;
          const diagnostic = computeDiagnostic("execute", error);
          enqueue(async () => {
            if (session?.room !== room.id || room.version !== request.version)
              return;
            room.setAiRunning(session.token, false);
            await publish();
            send({
              type: "error",
              message: new ComputeFailure(diagnostic).message,
              diagnostic,
            });
          });
        })
        .finally(() => {
          if (pending === active) pending = undefined;
        });
    } catch (error) {
      send({ type: "error", message: String(error) });
      failedVersion = room.version;
    }
  });
}, 100);
