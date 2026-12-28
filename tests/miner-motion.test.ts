import { expect, it } from "vitest";
import { MinerRigMotion } from "../src/client/miner/rig-motion";
import type { MinerHook } from "../src/domain/miner/types";

const hook: MinerHook = {
  phase: "swing",
  angle: 0,
  length: 0,
  direction: 1,
  pivotX: 0.5,
  targetId: null,
  nextBeatTick: 0,
};

it("advances every frame between snapshots, then smoothly reverses at the swing bound", () => {
  const motion = new MinerRigMotion();
  motion.sample(hook, 1, 0, false);
  const values = Array.from(
    { length: 7 },
    (_, i) => motion.sample(hook, 1, (i + 1) * 16, false).angle,
  );
  expect(
    values.every((angle, index) => index === 0 || angle > values[index - 1]),
  ).toBe(true);
  const turn = new MinerRigMotion();
  const pose = { ...hook, angle: 79 };
  turn.sample(pose, 1, 0, false);
  expect(turn.sample(pose, 1, 16, false).angle).toBeGreaterThan(79);
  expect(turn.sample(pose, 1, 64, false).angle).toBeLessThan(79);
  expect(
    turn.sample({ ...pose, direction: -1, angle: 80 }, 2, 80, false).angle,
  ).toBeLessThan(80);
});

it("nudges a late snapshot into place without jumping back from the displayed angle", () => {
  const motion = new MinerRigMotion();
  motion.sample(hook, 1, 0, false);
  const angle = motion.sample(hook, 1, 40, false).angle;
  const corrected = motion.sample({ ...hook, angle: 0.5 }, 2, 56, false).angle;
  expect(corrected).toBeGreaterThan(angle);
  expect(corrected - angle).toBeLessThan(1.5);
});

const mine: import("../src/domain/miner/types").MinerMineNode = {
  id: "shaft",
  scene: "mine",
  sourceKind: "battle",
  name: "矿洞",
  objects: [],
  mechanics: [],
  durationMs: 30000,
  timeLeftMs: 30000,
  waterLevel: 0,
  crittersStoppedTicks: 0,
  freezeTicks: 0,
};
const shot: MinerHook = { ...hook, phase: "shoot" };

it("continues from the casting preview, stops after one step and resets on rewind", () => {
  const motion = new MinerRigMotion();
  expect(motion.sample(shot, 8, 10, false, mine).length).toBeCloseTo(0.035);
  const preview = motion.sample(shot, 8, 50, false, mine).length;
  expect(motion.sample({ ...shot }, 8, 65, false, mine).length).toBeGreaterThan(
    preview,
  );
  expect(motion.sample(shot, 8, 900, false, mine).length).toBeCloseTo(0.174);
  expect(
    motion.sample({ ...shot, length: 0.174 }, 9, 920, false, mine).length,
  ).toBeCloseTo(0.174);
  expect(motion.sample(shot, 2, 950, true, mine).length).toBeCloseTo(0.035);
  expect(motion.sample(shot, 2, 1230, true, mine).length).toBeCloseTo(0.261);
});

it("stops at the nearest exposed edge and waits for the room before reeling", () => {
  const motion = new MinerRigMotion();
  const ore = {
    id: "g",
    kind: "goldSmall" as const,
    x: 0.5,
    y: 0.28,
    radius: 0.035,
    weight: 1,
    value: 60,
    hookedBy: null,
    removed: false,
    frozen: false,
    phantom: false,
  };
  const node = { ...mine, objects: [{ ...ore, id: "far", y: 0.32 }, ore] };
  const stop = (0.28 - 0.1) * 0.86 - 0.035;
  motion.sample(shot, 0, 0, true, node);
  expect(motion.sample(shot, 0, 500, true, node).length).toBeCloseTo(stop);
  expect(shot.targetId).toBeNull();
  expect(
    motion.sample(
      { ...shot, phase: "reel", length: stop, targetId: "g" },
      1,
      520,
      true,
      node,
    ).length,
  ).toBeCloseTo(stop);
});

it("respects flooded travel, side walls and shop positions", () => {
  const motion = new MinerRigMotion();
  motion.sample(shot, 0, 0, false, { ...mine, waterLevel: 0.08 });
  expect(
    motion.sample(shot, 0, 500, false, { ...mine, waterLevel: 0.08 }).length,
  ).toBeCloseTo(0.174 * 0.72);
  const side = { ...shot, angle: 80, pivotX: 0.92 };
  motion.sample(side, 1, 550, false, mine);
  expect(motion.sample(side, 1, 900, false, mine).length).toBeCloseTo(
    0.08 / Math.sin((80 * Math.PI) / 180),
  );
  expect(
    new MinerRigMotion().sample(shot, 1, 50, false, { ...mine, scene: "shop" })
      .length,
  ).toBe(0);
});

it("keeps the local cast extended if the zero-length confirmation crosses a tick", () => {
  const motion = new MinerRigMotion();
  motion.sample(shot, 2, 0, false, mine);
  const visible = motion.sample(shot, 2, 60, false, mine).length;
  expect(motion.sample(shot, 3, 72, false, mine).length).toBeCloseTo(visible);
});
