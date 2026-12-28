import { roomIdentityKey } from "./invitation";
import { recordClientLog } from "./diagnostics";
import { WindowComputeHost } from "./compute-host";
import {
  computeDiagnostic,
  ComputeFailure,
} from "../domain/compute-diagnostics";
import type { SearchHostRequest } from "./compute-ports";
import { SnapshotReplica, mergeSnapshotCanvas } from "../domain/sync";
import { gameRulesVersion } from "../domain/catalogue";
import {
  protocolVersion,
  type Command,
  type Response,
} from "../domain/protocol";

export interface Connection {
  send(command: Command): void;
  close(): void;
}

export class LocalConnection implements Connection {
  private worker = new Worker(new URL("./local-worker.ts", import.meta.url), {
    type: "module",
  });

  private host = new WindowComputeHost((failure) =>
    this.worker.postMessage(failure),
  );
  constructor(receive: (response: Response) => void) {
    this.worker.onmessage = (
      event: MessageEvent<Response | SearchHostRequest>,
    ) => {
      if (
        event.data.type === "search-open" ||
        event.data.type === "search-close"
      )
        this.host.handle(event.data);
      else
        receive(
          event.data.type === "snapshot"
            ? {
                ...event.data,
                snapshot: mergeSnapshotCanvas(event.data.snapshot),
              }
            : event.data,
        );
    };
    this.worker.onerror = (event) => {
      event.preventDefault();
      const diagnostic = computeDiagnostic("load", new Error(event.message), {
        script: "local-worker",
      });
      receive({
        type: "error",
        message: new ComputeFailure(diagnostic).message,
        diagnostic,
      });
    };
  }

  send(command: Command): void {
    this.worker.postMessage(command);
  }
  close(): void {
    this.host.close();
    this.worker.terminate();
  }
}

export class NetworkConnection implements Connection {
  private socket: WebSocket | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;
  private synchronized = false;
  private deadline: ReturnType<typeof setTimeout> | undefined;
  private pending = new Map<string, Command>();
  private attempts = 0;
  private session?: { room: string; token: string };
  private replica = new SnapshotReplica();
  private action?: {
    id: string;
    started: number;
    acknowledged: boolean;
    latencyMs?: number;
  };

  constructor(
    readonly endpoint: string,
    private initial: Extract<
      Command,
      { type: "create" | "join" | "restore-run" | "abandon-run" }
    >,
    private receive: (response: Response) => void,
    private status: (status: string) => void,
  ) {
    const url = new URL(endpoint);
    if (!["http:", "https:"].includes(url.protocol))
      throw new Error("服务地址需使用 http 或 https");
    if (initial.type === "join") {
      const saved = localStorage.getItem(roomIdentityKey(endpoint, initial.room));
      if (saved) this.initial = { ...initial, token: saved };
    }
    document.addEventListener("visibilitychange", this.resume);
    window.addEventListener("online", this.resume);
    window.addEventListener("pageshow", this.resume);
    this.connect();
  }

  send(command: Command): void {
    if (command.type === "action") {
      if (!this.synchronized) {
        this.receive({ type: "error", message: "牌桌正在同步，请稍后操作" });
        return;
      }
      if (this.action) return;
      this.action = {
        id: command.id,
        started: performance.now(),
        acknowledged: false,
      };
      this.receive({ type: "activity", pending: true });
    }
    if (
      command.type === "action" ||
      command.type === "chat" ||
      command.type === "chat-image" ||
      command.type === "achievement-chat"
    )
      this.pending.set(command.id, command);
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(command));
      if (
        (command.type === "action" || command.type === "snapshot") &&
        this.deadline === undefined
      )
        this.waitForSnapshot(this.socket);
    } else if (
      command.type !== "action" &&
      command.type !== "chat" &&
      command.type !== "chat-image" &&
      command.type !== "achievement-chat"
    )
      this.receive({ type: "error", message: "连接尚未恢复，请稍后操作" });
  }

  close(): void {
    this.stopped = true;
    document.removeEventListener("visibilitychange", this.resume);
    window.removeEventListener("online", this.resume);
    window.removeEventListener("pageshow", this.resume);
    clearTimeout(this.timer);
    clearTimeout(this.deadline);
    this.socket?.close();
  }

  private resume = (): void => {
    if (this.stopped || document.hidden) return;
    if (this.socket?.readyState === WebSocket.OPEN && this.session) {
      this.synchronized = false;
      this.status("正在恢复");
      this.send({ type: "snapshot", token: this.session.token });
      this.waitForSnapshot(this.socket);
    } else if (this.socket?.readyState !== WebSocket.CONNECTING) {
      clearTimeout(this.timer);
      this.connect();
    }
  };
  private waitForSnapshot(socket: WebSocket): void {
    clearTimeout(this.deadline);
    this.deadline = setTimeout(() => {
      if (this.stopped || socket !== this.socket) return;
      recordClientLog(
        "connection",
        `snapshot-timeout endpoint=${new URL(this.endpoint).origin} attempt=${this.attempts + 1}`,
      );
      this.status("同步超时，正在重新连接");
      socket.close();
    }, 15000);
  }
  private connect(): void {
    this.synchronized = false;
    this.status(this.attempts ? "重连中" : "连接中");
    const url = new URL("/connect", this.endpoint);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    this.replica = new SnapshotReplica();
    const socket = new WebSocket(url);
    this.socket = socket;
    this.waitForSnapshot(socket);
    recordClientLog(
      "connection",
      `connect endpoint=${url.origin} attempt=${this.attempts + 1}`,
    );
    socket.onopen = () => {
      if (this.stopped || socket !== this.socket) return;
      const command = this.session
        ? {
            type: "join",
            ...this.session,
            name:
              "name" in this.initial
                ? this.initial.name
                : localStorage.getItem("player-name") || "我",
          }
        : this.initial;
      this.socket!.send(JSON.stringify(command));
    };
    socket.onmessage = (event) => {
      if (this.stopped || socket !== this.socket) return;
      let response: Response;
      try {
        response = JSON.parse(event.data);
      } catch {
        recordClientLog("connection", "invalid-json");
        this.status("收到无效数据，正在重新连接");
        socket.close();
        return;
      }
      if (response.type === "snapshot" || response.type === "patch") {
        const snapshot = this.replica.apply(response);
        if (!snapshot) {
          if (this.session)
            this.send({ type: "snapshot", token: this.session.token });
          return;
        }
        response = { type: "snapshot", snapshot };
      }
      if (
        response.type === "snapshot" &&
        (response.snapshot.apiVersion !== protocolVersion ||
          response.snapshot.rulesVersion !==
            gameRulesVersion(
              response.snapshot.kind,
              response.snapshot.config?.mahjong.mode,
            ))
      ) {
        this.close();
        this.status("版本不兼容");
        this.receive({
          type: "error",
          message:
            "房间规则或协议版本不兼容，请更新房主客户端并重启房间服务，参与者刷新页面",
        });
        return;
      }
      if (response.type === "snapshot") {
        const resuming = !this.synchronized;
        this.synchronized = true;
        const restoring = this.deadline !== undefined;
        clearTimeout(this.deadline);
        this.deadline = undefined;
        this.attempts = 0;
        this.status("已连接");
        if (restoring)
          recordClientLog(
            "connection",
            `synchronized version=${response.snapshot.version}`,
          );
        if (resuming) {
          for (const command of this.pending.values())
            socket.send(JSON.stringify(command));
          if (this.action && !this.action.acknowledged)
            this.waitForSnapshot(socket);
        }
      }
      if (response.type === "session") {
        this.session = { room: response.room, token: response.token };
        localStorage.setItem(
          roomIdentityKey(this.endpoint, response.room),
          response.token,
        );
        this.status("正在同步牌桌");
      }
      if (response.type === "closed" || response.type === "left") {
        if (this.session)
          localStorage.removeItem(
            roomIdentityKey(this.endpoint, this.session.room),
          );
        this.close();
      }
      if (response.type === "ack") {
        this.pending.delete(response.id);
        if (response.id === this.action?.id) {
          this.action.acknowledged = true;
          this.action.latencyMs = Math.round(
            performance.now() - this.action.started,
          );
        }
      }
      if (response.type === "error") {
        // A refused first join (e.g. last seat taken) needs a new choice.
        // Retrying it on the snapshot deadline could claim a seat later.
        if (!this.session && this.initial.type === "join") {
          this.close();
          this.status("未加入房间");
        }
        if (response.id) this.pending.delete(response.id);
        else this.pending.clear();
        if (this.action && (!response.id || response.id === this.action.id)) {
          this.action = undefined;
          this.receive({ type: "activity", pending: false });
        }
      }
      this.receive(response);
      if (response.type === "snapshot" && this.action?.acknowledged) {
        const latencyMs = this.action.latencyMs;
        this.action = undefined;
        this.receive({ type: "activity", pending: false, latencyMs });
      }
    };
    socket.onerror = () => {
      if (this.stopped || socket !== this.socket) return;
      recordClientLog("connection", `transport-error endpoint=${url.origin}`);
      this.status("网络连接异常，等待重试");
    };
    socket.onclose = (event) => {
      if (this.stopped || socket !== this.socket) return;
      this.synchronized = false;
      clearTimeout(this.deadline);
      recordClientLog(
        "connection",
        `closed code=${event.code} pending=${this.pending.size}`,
      );
      if (event.code === 4001) {
        this.close();
        this.status("身份已在其他窗口恢复");
        return;
      }
      this.status("连接中断，正在恢复");
      this.timer = setTimeout(
        () => this.connect(),
        Math.min(10000, 1000 * 2 ** this.attempts++),
      );
    };
  }
}
