import { describe, expect, it } from "vitest";
import {
  FLIGHT_BIG_JUMPS,
  FLIGHT_RING_TILES,
  FLIGHT_START_INDEX,
  FLIGHT_TRACK,
  flightGridBaseCenter,
  flightGridBaseSlot,
  flightGridColorCell,
  flightGridColorPoint,
  flightGridLaneCell,
  flightGridPlanePoint,
  flightGridRingCell,
  flightTrackIndex,
} from "../src/client/flight/flightGrid";

describe("flight grid board", () => {
  it("builds a unique 52-cell ring and gives every cell one owner", () => {
    expect(FLIGHT_TRACK).toHaveLength(52);
    const keys = new Set(FLIGHT_TRACK.map(([col, row]) => `${col}:${row}`));
    expect(keys.size).toBe(52);
    expect(FLIGHT_RING_TILES).toHaveLength(52);
    expect(new Set(FLIGHT_RING_TILES.map((tile) => tile.index)).size).toBe(52);
    const counts = [0, 0, 0, 0].map((_, color) =>
      FLIGHT_RING_TILES.filter((tile) => tile.color === color).length,
    );
    expect(counts.every((count) => count > 0)).toBe(true);
    expect(counts.reduce((total, count) => total + count, 0)).toBe(52);
    expect(
      FLIGHT_RING_TILES.filter((tile) => tile.kind === "start"),
    ).toHaveLength(4);
    expect(FLIGHT_RING_TILES.filter((tile) => tile.kind === "tip")).toHaveLength(
      4,
    );
  });

  it("starts each color beside its corner base and ends at its lane mouth", () => {
    const starts = [
      flightGridRingCell(0, 1),
      flightGridRingCell(1, 1),
      flightGridRingCell(2, 1),
      flightGridRingCell(3, 1),
    ];
    expect(starts).toEqual([
      [6, 13],
      [1, 6],
      [8, 1],
      [13, 8],
    ]);
    expect(FLIGHT_START_INDEX).toEqual([39, 0, 13, 26]);
    expect(FLIGHT_TRACK[FLIGHT_START_INDEX[0]]).toEqual([6, 13]);
    const mouths = [0, 1, 2, 3].map((color) =>
      flightGridRingCell(color, 51),
    );
    expect(mouths).toEqual([
      [7, 14],
      [0, 7],
      [7, 0],
      [14, 7],
    ]);
    for (let color = 0; color < 4; color++) {
      const start = flightGridRingCell(color, 1);
      const second = flightGridRingCell(color, 2);
      expect(Math.abs(start[0] - second[0]) + Math.abs(start[1] - second[1])).toBe(
        1,
      );
    }
  });

  it("maps the five visible lane cells into the four arms", () => {
    expect([52, 53, 54, 55, 56].map((p) => flightGridLaneCell(0, p))).toEqual([
      [7, 13],
      [7, 12],
      [7, 11],
      [7, 10],
      [7, 9],
    ]);
    expect([52, 53, 54, 55, 56].map((p) => flightGridLaneCell(1, p))).toEqual([
      [1, 7],
      [2, 7],
      [3, 7],
      [4, 7],
      [5, 7],
    ]);
    expect([52, 53, 54, 55, 56].map((p) => flightGridLaneCell(2, p))).toEqual([
      [7, 1],
      [7, 2],
      [7, 3],
      [7, 4],
      [7, 5],
    ]);
    expect([52, 53, 54, 55, 56].map((p) => flightGridLaneCell(3, p))).toEqual([
      [13, 7],
      [12, 7],
      [11, 7],
      [10, 7],
      [9, 7],
    ]);
    expect(flightGridColorCell(0, 57)).toBeNull();
  });

  it("anchors the four big-jump shortcuts on same-colored jump squares", () => {
    for (const [, , color] of FLIGHT_BIG_JUMPS) {
      const source = flightGridRingCell(color, 15);
      const target = flightGridRingCell(color, 31);
      expect(source).not.toEqual(target);
      expect(
        FLIGHT_RING_TILES.find(
          (tile) => tile.col === source[0] && tile.row === source[1],
        )?.color,
      ).toBe(color);
      expect(
        FLIGHT_RING_TILES.find(
          (tile) => tile.col === target[0] && tile.row === target[1],
        )?.color,
      ).toBe(color);
    }
    // Position 27 is color 0's jump but color 2's start square; the start
    // square keeps the cell color, while the move rule is unchanged.
    const shared = flightTrackIndex(0, 27);
    const tile = FLIGHT_RING_TILES.find((entry) => entry.index === shared);
    expect(tile).toMatchObject({ color: 2, kind: "start" });
    expect(flightGridRingCell(2, 1)).toEqual(flightGridRingCell(0, 27));
  });

  it("places bases in the corners and keeps plane slots inside the tray", () => {
    expect(flightGridBaseCenter(0)).toEqual([-4.5, 4.5]);
    expect(flightGridBaseCenter(1)).toEqual([-4.5, -4.5]);
    expect(flightGridBaseCenter(2)).toEqual([4.5, -4.5]);
    expect(flightGridBaseCenter(3)).toEqual([4.5, 4.5]);
    for (let color = 0; color < 4; color++) {
      const [cx, cz] = flightGridBaseCenter(color);
      for (let slot = 0; slot < 4; slot++) {
        const [x, z] = flightGridBaseSlot(color, slot);
        expect(Math.abs(x - cx)).toBeCloseTo(0.84);
        expect(Math.abs(z - cz)).toBeCloseTo(0.84);
        expect(Math.abs(x - cx)).toBeLessThan(2.1);
        expect(Math.abs(z - cz)).toBeLessThan(2.1);
      }
    }
  });

  it("places planes on ring, lane, and base cells for both player counts", () => {
    expect(flightGridPlanePoint(0, 1, 2)).toEqual(
      (() => {
        const [x, z] = flightGridColorPoint(0, 1)!;
        return { x, z };
      })(),
    );
    expect(flightGridPlanePoint(1, 0, 4)).toEqual(
      (() => {
        const [x, z] = flightGridBaseSlot(0, 1);
        return { x, z };
      })(),
    );
    expect(flightGridPlanePoint(4, 0, 4)).toEqual(
      (() => {
        const [x, z] = flightGridBaseSlot(1, 0);
        return { x, z };
      })(),
    );
    expect(flightGridPlanePoint(0, 52, 4)).toEqual({ x: 0, z: 6 });
    expect(flightGridPlanePoint(0, 56, 4)).toEqual({ x: 0, z: 2 });
  });
});
