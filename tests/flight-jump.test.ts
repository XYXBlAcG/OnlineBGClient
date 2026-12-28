import { expect, it } from "vitest";
import { GameEngine } from "../src/domain/engine";
import { flightJumpSummary, flightMovePreview } from "../src/domain/flight";

function previewAt(from: number, dice: number) {
  const engine = new GameEngine();
  const state = engine.create("fxq", 2, `jump-${from}-${dice}`, false, {});
  if (state.kind !== "fxq") throw new Error("wrong game");
  const view = state.view;
  view.planePositionList[0] = from;
  view.planePositionList[4] = 0;
  view.state = 4;
  view.lastDice = dice;
  const candidate = engine
    .candidates(state, 0)
    .find((item) => item.action.type === "fxq-move");
  if (candidate?.action.type !== "fxq-move") throw new Error("missing move");
  const preview = flightMovePreview(view, 0, candidate.action.plane);
  if (!preview) throw new Error("missing preview");
  return preview;
}

it("tags single and chained jumps from the domain preview", () => {
  const single = previewAt(19, 4);
  expect(single).toMatchObject({ to: 27, base: 4, jumped: true });
  expect(flightJumpSummary(single)).toEqual({
    extra: 4,
    chained: false,
    tag: "跳 +4",
  });
  const chained = previewAt(11, 4);
  expect(chained).toMatchObject({ to: 31, base: 4, jumped: true });
  expect(flightJumpSummary(chained)).toEqual({
    extra: 16,
    chained: true,
    tag: "连跳 +16",
  });
  expect(flightJumpSummary(previewAt(15, 4))).toEqual({
    extra: 16,
    chained: true,
    tag: "连跳 +16",
  });
});

it("ignores takeoff, normal moves, bounces and returns", () => {
  expect(previewAt(0, 6)).toMatchObject({ to: 1, base: 6, jumped: false });
  expect(flightJumpSummary(previewAt(0, 6))).toBeNull();
  expect(
    flightJumpSummary({
      from: 10,
      to: 14,
      base: 4,
      weatherMove: 0,
      boost: 0,
    }),
  ).toBeNull();
  expect(
    flightJumpSummary({
      from: 54,
      to: 56,
      base: 4,
      weatherMove: 0,
      boost: 0,
    }),
  ).toBeNull();
  expect(
    flightJumpSummary({
      from: 10,
      to: 0,
      base: 4,
      weatherMove: 0,
      boost: 0,
    }),
  ).toBeNull();
});

it("counts weather and boost before measuring the jump bonus", () => {
  expect(
    flightJumpSummary({
      from: 11,
      to: 31,
      base: 2,
      weatherMove: 0,
      boost: 2,
    }),
  ).toEqual({ extra: 16, chained: true, tag: "连跳 +16" });
  expect(
    flightJumpSummary({
      from: 10,
      to: 31,
      base: 4,
      weatherMove: 1,
      boost: 0,
    }),
  ).toEqual({ extra: 16, chained: true, tag: "连跳 +16" });
});
