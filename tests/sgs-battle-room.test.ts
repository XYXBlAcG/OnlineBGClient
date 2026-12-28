import { expect, it } from "vitest";
import { Room } from "../src/domain/room";
import { tableCues } from "../src/client/table-cues";
import { outcome } from "../src/client/dev/sgs-moments";
import { publicOrigins } from "../src/client/dev/sgs-plays";
import { replyFor } from "../src/client/dev/sgs-narration";

it("同局两席与旁观者看到相同出牌归属，响应后才扣血，各自结算", () => {
  const room = new Room(
    "battle2",
    {
      kind: "sgs",
      humans: 2,
      ai: [],
      team: false,
      training: false,
    },
    "pick2",
  );
  const players = [room.claim("甲"), room.claim("乙")];
  players.forEach((t) => room.setReady(t, true));
  room.start(players[0]);
  const watch = room.watch("旁观");
  const project = (token: string) => {
    const state = room.snapshot(token).state;
    if (state?.kind !== "sgs") throw new Error("应为三国杀对局");
    return state;
  };
  let strikes = 0,
    damage = 0;
  for (let i = 0; i < 80; i++) {
    room.resolveIfDue(Date.now() + 5000);
    if (room.snapshot(players[0]).finished) break;
    const seat = room.engine
      .actors(room.state!)
      .find((a) => room.snapshot(players[a]).candidates.length);
    if (seat === undefined) throw new Error("找不到行动座位");
    const { version, candidates } = room.snapshot(players[seat]);
    const move =
      candidates.find((c) => c.label.startsWith("确定 杀 →")) ??
      candidates.find((c) => c.label.startsWith("确定 决斗")) ??
      candidates[0];
    const before = project(watch);
    room.act(players[seat], "battle-" + i, version, move.action);
    const after = project(watch);
    const sounds = tableCues(before, after, -1, true).map((c) => c.kind);
    if (sounds.includes("damage")) damage++;
    if (move.label.startsWith("确定 杀 →") && after.view.dcdType === 5) {
      strikes++;
      expect(sounds).toContain("slap");
      expect(sounds).not.toContain("damage");
      for (const token of [...players, watch]) {
        const { view } = project(token);
        expect([...publicOrigins(view).values()]).toContainEqual({
          seat,
          targets: [1 - seat],
        });
        expect(replyFor(view, 1 - seat, false)?.text).toContain("闪");
      }
    }
  }
  expect(strikes).toBeGreaterThan(0);
  expect(damage).toBeGreaterThan(0);
  const final = project(watch).view;
  expect(outcome(final, -1)?.title).toBe("对局结束");
  expect(
    players.map((t, i) => outcome(project(t).view, i)?.title).sort(),
  ).toEqual(["战败", "胜利"]);
  expect(outcome(final, -1)?.summary).toContain("获胜");
});
