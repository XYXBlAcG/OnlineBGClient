const DDZ_RANKS = [
  0, 14, 15, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 3, 4, 5, 6, 7, 8, 9,
  10, 11, 12, 13, 14, 15, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 3, 4, 5,
  6, 7, 8, 9, 10, 11, 12, 13, 54, 53,
];

export function ddzCardRank(cardId: number): number {
  if (!Number.isFinite(cardId) || cardId <= 0) return 0;
  const normalized = ((((Math.trunc(cardId) - 1) % 54) + 54) % 54) + 1;
  return DDZ_RANKS[normalized] ?? 0;
}

// Position occupied columns around the list centre. The native rank order,
// vertical stack, card scale and z-index remain owned by the renderer.
export function handColumnOffsets(lefts: number[]) {
  const columns = [...new Set(lefts)].sort((a, b) => a - b);
  const cardWidth = (116 * 70) / 159;
  const pitch = 31;
  const middle = (columns.length - 1) / 2;
  return columns.map((left, index) => ({
    left,
    offset: (index - middle) * pitch - cardWidth / 2 - left,
  }));
}
