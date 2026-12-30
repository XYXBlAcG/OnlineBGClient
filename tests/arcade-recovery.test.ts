import { expect, it } from "vitest";
import { Room } from "../src/domain/room";
import { gameWinner } from "../src/domain/game-result";
import { GameEngine } from "../src/domain/engine";

it.each([true, false])(
  "can retreat from a paused mine and play the next stage, countdown=%s",
  (countdown) => {
    const room = new Room("rescue", {
      kind: "miner",
      humans: 1,
      ai: [{ difficulty: "normal", name: "队友" }],
      team: false,
      training: false,
      arcade: true,
      arcadeSettings: { countdown, actionLimit: false },
    });
    const host = room.claim("矿工");
    room.start(host);
    const route = room.snapshot(host).arcade!;
    const base = { run: route.id, stage: route.stage };
    room.arcadeAction(host, {
      type: "vote",
      ...base,
      option: route.options[0].id,
    });
    room.setMinerPaused(host, true);
    expect(room.snapshot(host).paused).toBe(true);
    room.arcadeAction(host, { type: "retreat", ...base });
    const result = room.snapshot(host);
    expect(result.paused).toBe(false);
    expect(result.arcade?.phase).toBe("reward");
    expect(result.arcade?.results[0].won).toBe(false);
    expect(() =>
      room.arcadeAction(host, { type: "retreat", ...base }),
    ).toThrow();
    room.arcadeAction(host, { type: "ready", ...base });
    expect(room.snapshot(host).arcade?.stage).toBe(route.stage + 1);
  },
);

it("credits the winning miners, including team games", () => {
  const state = new GameEngine().create("miner", 4, "team", true);
  if (state.kind !== "miner") throw Error();
  state.view.result = {
    mode: "friendly",
    won: false,
    quota: 10,
    score: 15,
    ranking: [],
    winningTeam: 1,
  };
  expect([0, 1, 2, 3].map((seat) => gameWinner(state, seat))).toEqual([
    false,
    true,
    false,
    true,
  ]);
  state.view.result.winningTeam = undefined;
  state.view.result.won = true;
  expect(gameWinner(state, 0)).toBe(true);
});
