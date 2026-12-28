import { expect, it } from "vitest";
import { GameEngine } from "../src/domain/engine";
import { actionSchema } from "../src/domain/protocol";
import {
  cutSelection,
  editSelection,
} from "../src/domain/drawguess/selection-edit";
import type { DrawPoint, DrawStroke } from "../src/domain/drawguess/types";
import { dragTransform } from "../src/client/fayu/selection-handles";
const cut = {
  seed: "abcd".repeat(6),
  polygon: [
    [40, 20],
    [60, 20],
    [60, 80],
    [40, 80],
  ] as DrawPoint[],
};
const line: DrawStroke = {
  id: "a",
  ink: "ink",
  nextPart: 1,
  tool: "line",
  points: [
    [10, 50],
    [90, 50],
  ],
};
const edit = {
  type: "draw-move-selection",
  ids: ["a"],
  dx: 0,
  dy: 40,
  round: 0,
  cut,
} as const;
it("cuts and moves in one reversible room action", () => {
  const engine = new GameEngine();
  let state = engine.create("drawguess", 3, "trim", false);
  if (state.kind !== "drawguess" || state.mode !== "classic") throw Error();
  const actor = state.view.artist;
  const apply = (a: unknown) => {
    state = engine.apply(state, actor, actionSchema.parse(a), "trim");
    if (state.kind !== "drawguess" || state.mode !== "classic") throw Error();
    return state.view.strokes;
  };
  const before = apply({ ...line, type: "draw-stroke", round: 0, part: 0 });
  const after = apply(edit);
  expect(after.map((s) => s.points)).toEqual([
    [
      [10, 50],
      [40, 50],
    ],
    [
      [40, 90],
      [60, 90],
    ],
    [
      [60, 50],
      [90, 50],
    ],
  ]);
  expect(apply({ type: "draw-history", direction: "undo", round: 0 })).toEqual(
    before,
  );
  expect(apply({ type: "draw-history", direction: "redo", round: 0 })).toEqual(
    after,
  );
});
it("removes inside segments only, including multiple crossings", () => {
  const path: DrawStroke = {
    ...line,
    tool: "rect",
    points: [
      [10, 30],
      [90, 70],
    ],
  };
  const outside = { ...line, id: "other", layer: 2 };
  const r = editSelection([path, outside], {
    ...edit,
    ids: ["a"],
    remove: true,
  });
  expect(r.at(-1)).toBe(outside);
  expect(
    r.slice(0, -1).every((s) => s.points.every(([x]) => x <= 40 || x >= 60)),
  ).toBe(true);
  expect(cutSelection([path], ["a"], cut).ids).toHaveLength(2);
});
it("rotates rectangles around the center and keeps their edges straight", () => {
  const result = editSelection(
    [
      {
        ...line,
        tool: "rect",
        points: [
          [10, 40],
          [90, 60],
        ],
      },
    ],
    {
      ids: ["a"],
      dx: 0,
      dy: 0,
      transform: { angle: Math.PI / 2, scale: 1, origin: [50, 50] },
    },
  );
  expect(result[0]).toMatchObject({
    polyline: true,
    points: [
      [60, 10],
      [60, 90],
      [40, 90],
      [40, 10],
      [60, 10],
    ],
  });
});
it("snaps angles and scales around the opposite corner", () => {
  const handle = {
    position: [50, 10] as DrawPoint,
    origin: [50, 50] as DrawPoint,
    cursor: "alias",
    rotate: true,
  };
  expect(
    dragTransform({ handle, start: [50, 10], current: [80, 21], snap: true })
      ?.angle,
  ).toBeCloseTo(Math.PI / 4);
  expect(
    dragTransform({
      handle: { ...handle, rotate: false },
      start: [50, 10],
      current: [50, 30],
    })?.scale,
  ).toBe(0.5);
});
