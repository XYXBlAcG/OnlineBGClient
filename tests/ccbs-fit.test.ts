import { expect, it } from "vitest";
import {
  SPLENDOR_CARD_HEIGHT,
  SPLENDOR_NOBLE_SIZE,
  SPLENDOR_ROW_GAP,
  SPLENDOR_MARKET_ROWS,
  splendorFitColumnWidth,
  splendorFitScale,
  splendorMarketRowsHeight,
} from "../src/client/splendor/fit";

it("fits three splendor market rows into the desktop table height", () => {
  const column = splendorFitColumnWidth(1280);
  expect(column).toBeCloseTo(307.2, 5);
  const marketWidth = 1233 - column - 8;
  const scale = splendorFitScale({ height: 642, width: marketWidth });
  expect(scale).toBeGreaterThanOrEqual(1);
  expect(scale).toBeCloseTo(1.044, 3);
  expect(splendorMarketRowsHeight(scale)).toBeLessThanOrEqual(642 - 2);
  expect(SPLENDOR_CARD_HEIGHT * scale).toBeGreaterThan(166);
  expect(SPLENDOR_NOBLE_SIZE * scale).toBeGreaterThan(114);
});

it("uses the tighter of height and width and clamps extreme desks", () => {
  const byHeight = splendorFitScale({ height: 500, width: 700 });
  expect(byHeight).toBeCloseTo(
    (500 - 2 - SPLENDOR_MARKET_ROWS * SPLENDOR_ROW_GAP) /
      (SPLENDOR_NOBLE_SIZE +
        SPLENDOR_MARKET_ROWS * SPLENDOR_CARD_HEIGHT),
    3,
  );
  expect(splendorFitScale({ height: 720, width: 300 })).toBe(0.6);
  expect(splendorFitScale({ height: 4000, width: 4000 })).toBe(1.35);
  expect(splendorFitScale({ height: 0, width: 0 })).toBe(0.6);
});

it("computes a bounded right column width", () => {
  expect(splendorFitColumnWidth(800)).toBe(240);
  expect(splendorFitColumnWidth(1280)).toBeCloseTo(307.2, 5);
  expect(splendorFitColumnWidth(1800)).toBe(320);
});
