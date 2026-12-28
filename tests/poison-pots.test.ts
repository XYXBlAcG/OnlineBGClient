import { expect, it } from "vitest";
import { UpstreamRuntime } from "../src/upstream/runtime";
import {
  POISON_POT_CAP,
  poisonCardInfo,
  poisonPotStatus,
  poisonPotSummaries,
  poisonPotSummary,
} from "../src/client/poison/pots";

it("matches upstream poison card values, colors and special ids", () => {
  const nX = new UpstreamRuntime().load(2437).nX as (
    card: number,
  ) => [number, number];
  for (let id = 0; id < 50; id++) {
    const info = poisonCardInfo(id);
    expect([info.color, info.value], `card ${id}`).toEqual(nX(id));
    expect(info.special, `card ${id}`).toBe(id >= 42);
  }
  expect(poisonCardInfo(42)).toMatchObject({
    color: 0,
    value: 4,
    special: true,
    colorName: "剧毒",
  });
  expect(poisonCardInfo(0)).toMatchObject({ color: 1, value: 1 });
  expect(poisonCardInfo(13)).toMatchObject({ color: 1, value: 7 });
  expect(poisonCardInfo(14)).toMatchObject({ color: 2, value: 1 });
  expect(poisonCardInfo(41)).toMatchObject({ color: 3, value: 7 });
});

it("derives pot statuses at empty, warning and danger thresholds", () => {
  expect(POISON_POT_CAP).toBe(13);
  expect(poisonPotStatus(0)).toBe("empty");
  expect(poisonPotStatus(9)).toBe("safe");
  expect(poisonPotStatus(10)).toBe("warning");
  expect(poisonPotStatus(12)).toBe("warning");
  expect(poisonPotStatus(13)).toBe("danger");
  expect(poisonPotStatus(14)).toBe("danger");
  const safe = poisonPotSummary(0, [0, 0, 0, 0, 0]);
  expect(safe).toMatchObject({
    name: "红锅",
    color: "red",
    total: 5,
    cap: 13,
    remaining: 8,
    status: "safe",
    statusLabel: "安全",
  });
  const dangerous = poisonPotSummary(1, [12, 7, 2, 1]);
  expect(dangerous.total).toBe(13);
  expect(dangerous.status).toBe("danger");
  expect(dangerous.statusLabel).toBe("危险");
  expect(dangerous.name).toBe("蓝锅");
  const exploded = poisonPotSummary(2, [12, 12]);
  expect(exploded.total).toBe(14);
  expect(exploded.status).toBe("danger");
  expect(exploded.statusLabel).toBe("已爆锅");
});

it("summarizes all three pots including special cards", () => {
  const summaries = poisonPotSummaries([
    [42, 43],
    [12, 7, 2, 1],
    [],
  ]);
  expect(summaries).toHaveLength(3);
  expect(summaries[0]).toMatchObject({
    name: "红锅",
    total: 8,
    specialCount: 2,
    status: "safe",
  });
  expect(summaries[1]).toMatchObject({
    name: "蓝锅",
    total: 13,
    status: "danger",
    statusLabel: "危险",
  });
  expect(summaries[2]).toMatchObject({
    name: "紫锅",
    total: 0,
    status: "empty",
    statusLabel: "空锅",
  });
  expect(poisonPotSummaries(null).map((summary) => summary.total)).toEqual([
    0, 0, 0,
  ]);
});
