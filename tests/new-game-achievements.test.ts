import { expect, it } from "vitest";
import { evaluateReplay } from "../src/domain/achievements";
import { gameRulesVersion } from "../src/domain/catalogue";
import { classicGolfCourses } from "../src/domain/golf/courses";
import { configSchema } from "../src/domain/protocol";
import { Replay, type ReplayRecord } from "../src/domain/replay";
import type { Action } from "../src/domain/actions";

function fixture(kind: "drawguess" | "golf" | "miner", humans: number) {
  const record: ReplayRecord = {
    config: configSchema.parse({
      kind,
      humans,
      ai: [],
      training: false,
      team: false,
    }),
    format: 1,
    room: "test",
    seed: "achievement",
    rulesVersion: gameRulesVersion(kind),
    names: Array.from({ length: humans }, (_, i) => String(i)),
    events: [],
    startedAt: 1,
  };
  const act = (actor: number, action: Action) =>
    record.events.push({
      type: "action",
      actor,
      action,
      seed: "play",
      version: record.events.length + 1,
    });
  return { record, act };
}

it("uses the first try per drawing, and credits the artist separately", () => {
  const { record, act } = fixture("drawguess", 4);
  for (let round = 0; round < 4; round++) {
    const state = new Replay(record).frame(record.events.length);
    if (state.kind !== "drawguess" || state.mode !== "classic") throw Error();
    for (let i = 0; i < 4; i++) {
      if (i === round) continue;
      if (i === 1) act(i, { type: "draw-guess", round, text: "错了" });
      act(i, { type: "draw-guess", round, text: state.view.prompt! });
    }
    act(round, { type: "draw-next", round });
  }
  expect(evaluateReplay(record, 0).achievements).toEqual([
    "drawguess.insight",
    "drawguess.gallery",
    "drawguess.sleuth",
  ]);
  expect(evaluateReplay(record, 1).achievements).toEqual(["drawguess.gallery"]);
});

it("awards a hole in one and a par streak only on a finished scorecard", () => {
  const { record, act } = fixture("golf", 2);
  const course = { ...classicGolfCourses[0], cup: { x: 2, y: 4 } };
  record.golfCourses = [course, course, course];
  for (let hole = 0; hole < 3; hole++) {
    if (hole) act(0, { type: "golf-next", hole: hole - 1 });
    for (const seat of [0, 1])
      act(seat, {
        type: "golf-putt",
        hole,
        aim: 0,
        power: 0.16,
        previousStrokes: 0,
      });
  }
  expect(evaluateReplay(record, 0).achievements).toEqual([
    "golf.birdie",
    "golf.ace",
    "golf.steady",
  ]);
  record.events.pop();
  expect(evaluateReplay(record, 0).achievements).toEqual([]);
});

it("advances a real blackout mine through a catch and credits only its leading miner", () => {
  const { record, act } = fixture("miner", 2);
  record.seed = "shaft22";
  record.arcadeScenario = {
    kind: "miner",
    durationMs: 45000,
    boss: false,
    target: 1,
    untimed: true,
  };
  expect(new Replay(record).frame(0)).toMatchObject({
    view: { phase: "live", node: { mechanics: ["blackout"] } },
  });
  act(0, { type: "miner-action", move: { type: "drop", angle: 27 } });
  for (let i = 0; i < 18; i++)
    record.events.push({ type: "resolution", seed: "tick", version: i + 2 });
  expect(evaluateReplay(record, 0)).toEqual({
    winner: true,
    achievements: ["miner.foreman"],
  });
  expect(evaluateReplay(record, 1)).toEqual({ winner: true, achievements: [] });
});
