export const SPLENDOR_CARD_WIDTH = 120;
export const SPLENDOR_CARD_HEIGHT = 160;
export const SPLENDOR_NOBLE_SIZE = 110;
export const SPLENDOR_ROW_GAP = 8;
export const SPLENDOR_COLUMN_GAP = 8;
export const SPLENDOR_MARKET_ROWS = 3;
export const SPLENDOR_ROW_CARDS = 5;
export const SPLENDOR_MIN_SCALE = 0.6;
export const SPLENDOR_MAX_SCALE = 1.35;
export const SPLENDOR_DESKTOP_MIN_WIDTH = 900;

export function splendorFitScale({
  height,
  width,
}: {
  height: number;
  width: number;
}): number {
  const usableHeight = Math.max(
    0,
    height - 2 - SPLENDOR_MARKET_ROWS * SPLENDOR_ROW_GAP,
  );
  const usableWidth = Math.max(
    0,
    width - 2 - (SPLENDOR_ROW_CARDS - 1) * SPLENDOR_COLUMN_GAP,
  );
  const byHeight =
    usableHeight /
    (SPLENDOR_NOBLE_SIZE + SPLENDOR_MARKET_ROWS * SPLENDOR_CARD_HEIGHT);
  const byWidth = usableWidth / (SPLENDOR_ROW_CARDS * SPLENDOR_CARD_WIDTH);
  const scale = Math.min(byHeight, byWidth);
  if (!Number.isFinite(scale) || scale <= 0) return SPLENDOR_MIN_SCALE;
  return (
    Math.round(
      Math.min(SPLENDOR_MAX_SCALE, Math.max(SPLENDOR_MIN_SCALE, scale)) * 1000,
    ) / 1000
  );
}

export function splendorFitColumnWidth(viewportWidth: number): number {
  return Math.min(320, Math.max(240, viewportWidth * 0.24));
}

export function splendorMarketRowsHeight(scale: number): number {
  return (
    (SPLENDOR_NOBLE_SIZE + SPLENDOR_MARKET_ROWS * SPLENDOR_CARD_HEIGHT) * scale +
    SPLENDOR_MARKET_ROWS * SPLENDOR_ROW_GAP
  );
}
