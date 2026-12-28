const DDZ_RANKS = [
  0, 14, 15, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 3, 4, 5, 6, 7,
  8, 9, 10, 11, 12, 13, 14, 15, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 3,
  4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 54, 53,
];

export function ddzCardRank(cardId: number): number {
  if (!Number.isFinite(cardId) || cardId <= 0) return 0;
  const normalized = (((Math.trunc(cardId) - 1) % 54) + 54) % 54 + 1;
  return DDZ_RANKS[normalized] ?? 0;
}
