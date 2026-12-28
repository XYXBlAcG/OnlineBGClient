import { expect, it } from "vitest";
import { GameEngine } from "../src/domain/engine";
import { Strategies } from "../src/domain/strategies";
import { ddzCombo, ddzSpecial } from "../src/client/ddz-table-meta";
import { contactNoise, ddzDealCues, tableCues } from "../src/client/table-cues";

it("识别斗地主常见牌型与王炸炸弹", () => {
  expect(ddzCombo([1])).toEqual({ code: "single", label: "单张" });
  expect(ddzCombo([1, 14])).toEqual({ code: "pair", label: "对子" });
  expect(ddzCombo([53, 54])).toEqual({ code: "rocket", label: "王炸" });
  expect(ddzCombo([3, 16, 29, 42])).toEqual({ code: "bomb", label: "炸弹" });
  expect(ddzCombo([3, 16, 29, 4])?.code).toBe("trio1");
  expect(ddzCombo([3, 16, 29, 4, 17])?.code).toBe("trio2");
  expect(ddzCombo([3, 4, 5, 6, 7])?.code).toBe("straight");
  expect(ddzCombo([3, 16, 4, 17, 5, 18])?.code).toBe("pairs");
  expect(ddzCombo([3, 16, 29, 4, 17, 30])?.code).toBe("plane");
  expect(ddzCombo([3, 16, 29, 4, 17, 30, 5, 6])?.code).toBe("plane1");
  expect(ddzCombo([3, 16, 29, 4, 17, 30, 5, 18, 6, 19])?.code).toBe("plane2");
  expect(ddzCombo([3, 16, 29, 42, 4, 5])?.code).toBe("four2");
  expect(ddzCombo([1, 3])).toBeNull();
  expect(ddzCombo([3, 4, 5, 6, 2])).toBeNull();
  expect(ddzSpecial([3, 16, 29, 42])).toBe("bomb");
  expect(ddzSpecial([53, 54])).toBe("rocket");
  expect(ddzSpecial([3, 4, 5, 6, 7])).toBeNull();
});

it("斗地主发牌、翻底牌、落牌与结算各自触发短音效", () => {
  const engine = new GameEngine();
  const fresh = engine.create("ddz", 3, "cues");
  expect(ddzDealCues(true).map((cue) => cue.kind)).toEqual([
    "paper",
    "paper",
    "paper",
    "paper",
  ]);
  expect(ddzDealCues(false)).toHaveLength(1);
  const claim = engine.apply(
    fresh,
    0,
    { type: "ddz-claim" },
    "claim",
  );
  expect(claim.kind).toBe("ddz");
  const reveal = tableCues(fresh, claim, 0, true);
  expect(reveal.filter((cue) => cue.kind === "paper")).toHaveLength(3);
  expect(reveal.at(-1)).toMatchObject({ kind: "slap" });
  expect(tableCues(claim, claim, 0, true)).toEqual([]);

  const actor = engine.actors(claim)[0];
  const play = engine
    .candidates(claim, actor)
    .find((candidate) => candidate.action.type === "ddz-play");
  if (!play || play.action.type !== "ddz-play") throw new Error("no play");
  const afterPlay = engine.apply(claim, actor, play.action, "play");
  const landed = tableCues(claim, afterPlay, actor, true);
  expect(landed.map((cue) => cue.kind)).toEqual(["paper", "slap"]);
  expect(landed[1].ms).toBe(292);
  expect(landed.every((cue) => cue.pan === 0)).toBe(true);
  const observedFromNextSeat = tableCues(claim, afterPlay, 1, true);
  expect(observedFromNextSeat.every((cue) => cue.pan === -0.46)).toBe(true);
  for (const kind of ["click", "tick"] as const) {
    const samples = contactNoise(kind, 48000);
    const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
    expect(samples.length / 48000).toBeLessThan(0.6);
    expect(peak).toBeGreaterThan(0.05);
    expect(peak * 0.64).toBeLessThan(1);
  }
  const nextActor = engine.actors(afterPlay)[0];
  const pass = engine
    .candidates(afterPlay, nextActor)
    .find((candidate) => candidate.action.type === "ddz-pass");
  if (pass) {
    const afterPass = engine.apply(afterPlay, nextActor, pass.action, "pass");
    expect(tableCues(afterPlay, afterPass, actor, true)).toEqual([]);
  }

  const ai = new Strategies();
  let current = afterPlay;
  let previous = afterPlay;
  let finished = false;
  for (let turn = 0; turn < 300 && !engine.finished(current); turn++) {
    const seat = engine.actors(current)[0];
    const decision = ai.decide(
      engine.project(current, seat),
      seat,
      "easy",
      `cue:${turn}`,
    );
    previous = current;
    current = engine.apply(current, seat, decision.chosen, `cue:${turn}`);
    if (engine.finished(current)) {
      finished = true;
      break;
    }
  }
  expect(finished).toBe(true);
  expect(tableCues(previous, current, 0, true).some((cue) => cue.kind === "win")).toBe(true);

  const redeal = engine.create("ddz", 3, "cues");
  const deal = tableCues(current, redeal, 0, true);
  expect(deal.filter((cue) => cue.kind === "paper")).toHaveLength(4);
});
