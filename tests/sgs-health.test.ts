import { describe, expect, it } from "vitest";

import { healthChanges } from "../src/client/dev/sgs-health";

describe("healthChanges", () => {
  it("returns each changed seat with the new value minus the old value", () => {
    expect(healthChanges([10, 8, 4], [7, 8, 9])).toEqual([
      { seat: 0, delta: -3 },
      { seat: 2, delta: 5 },
    ]);
  });

  it("returns no changes on the first frame", () => {
    expect(healthChanges(undefined, [10, 0, -2])).toEqual([]);
  });

  it("accepts zero and negative health values", () => {
    expect(healthChanges([5, 2, -1], [0, -3, -1])).toEqual([
      { seat: 0, delta: -5 },
      { seat: 1, delta: -5 },
    ]);
  });

  it("ignores unchanged seats", () => {
    expect(healthChanges([10, 20], [10, 20])).toEqual([]);
  });

  it("ignores seats that appear or disappear", () => {
    expect(healthChanges([10, 20], [10, 20, 30])).toEqual([]);
    expect(healthChanges([10, 20, 30], [10, 20])).toEqual([]);
  });

  it("still compares the overlapping seats when the array length changes", () => {
    expect(healthChanges([10, 20, 30], [10, 25])).toEqual([
      { seat: 1, delta: 5 },
    ]);
  });

  it("ignores non-finite values on either frame", () => {
    const previous = [
      10,
      Number.NaN,
      5,
      Number.POSITIVE_INFINITY,
      3,
      Number.NEGATIVE_INFINITY,
    ];
    const current = [8, 4, Number.NaN, 2, Number.POSITIVE_INFINITY, 6];

    expect(healthChanges(previous, current)).toEqual([{ seat: 0, delta: -2 }]);
  });

  it("handles empty arrays", () => {
    expect(healthChanges([], [])).toEqual([]);
  });

  it("does not modify its inputs", () => {
    const previous = Object.freeze([10, 20, 30]);
    const current = Object.freeze([7, 20, 25]);

    healthChanges(previous, current);

    expect(previous).toEqual([10, 20, 30]);
    expect(current).toEqual([7, 20, 25]);
  });
});
