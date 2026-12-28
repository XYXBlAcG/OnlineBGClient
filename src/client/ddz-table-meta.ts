const RANKS = [14, 15, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13];

export type DdzComboCode =
  | "single"
  | "pair"
  | "trio"
  | "trio1"
  | "trio2"
  | "straight"
  | "pairs"
  | "plane"
  | "plane1"
  | "plane2"
  | "four2"
  | "bomb"
  | "rocket";

export const ddzComboLabels: Record<DdzComboCode, string> = {
  single: "单张",
  pair: "对子",
  trio: "三张",
  trio1: "三带一",
  trio2: "三带二",
  straight: "顺子",
  pairs: "连对",
  plane: "飞机",
  plane1: "飞机带单",
  plane2: "飞机带对",
  four2: "四带二",
  bomb: "炸弹",
  rocket: "王炸",
};

const classOf = (card: number) => (((Math.trunc(card) - 1) % 54) + 54) % 54 + 1;

export function ddzRank(card: number): number {
  const cardClass = classOf(card);
  if (cardClass === 53) return 17;
  if (cardClass === 54) return 16;
  return RANKS[(cardClass - 1) % 13];
}

function consecutive(sorted: number[]): boolean {
  if (!sorted.length || sorted[sorted.length - 1] > 14) return false;
  return sorted.every((rank, index) => index === 0 || rank === sorted[index - 1] + 1);
}

export function ddzCombo(
  cards: number[],
): { code: DdzComboCode; label: string } | null {
  if (!cards.length) return null;
  const ranks = cards.map(ddzRank).sort((a, b) => a - b);
  const frequency = new Map<number, number>();
  for (const rank of ranks) frequency.set(rank, (frequency.get(rank) ?? 0) + 1);
  const entries = [...frequency.entries()].sort((a, b) => a[0] - b[0]);
  const count = cards.length;
  const result = (code: DdzComboCode) => ({ code, label: ddzComboLabels[code] });

  if (count === 1) return result("single");
  if (count === 2) {
    if (ranks[0] === 16 && ranks[1] === 17) return result("rocket");
    if (ranks[0] === ranks[1]) return result("pair");
    return null;
  }
  if (count === 3) return frequency.size === 1 ? result("trio") : null;
  if (count === 4) {
    if (frequency.size === 1) return result("bomb");
    if (entries.some(([, n]) => n === 3)) return result("trio1");
    return null;
  }
  if (
    entries.length === 5 &&
    entries.every(([, n]) => n === 1) &&
    consecutive(ranks) &&
    ranks[ranks.length - 1] < 15
  )
    return result("straight");
  if (entries.length === 2 && entries.some(([, n]) => n === 3) && entries.some(([, n]) => n === 2))
    return result("trio2");

  if (entries.every(([, n]) => n === 1) && count >= 5 && consecutive(ranks))
    return result("straight");
  if (entries.every(([, n]) => n === 2) && entries.length >= 3) {
    const pairRanks = entries.map(([rank]) => rank);
    if (consecutive(pairRanks)) return result("pairs");
  }
  if (entries.some(([, n]) => n === 4)) return result("four2");

  const tripleRun: number[] = [];
  for (const [rank, n] of entries) {
    if (n === 3) tripleRun.push(rank);
  }
  if (tripleRun.length >= 2 && consecutive(tripleRun)) {
    const extra = count - tripleRun.length * 3;
    const wings = entries.filter(([rank]) => !tripleRun.includes(rank));
    if (extra === 0) return result("plane");
    if (extra === tripleRun.length && wings.every(([, n]) => n === 1))
      return result("plane1");
    if (extra === tripleRun.length * 2 && wings.every(([, n]) => n === 2))
      return result("plane2");
  }
  return null;
}

export function ddzSpecial(cards: number[]): "bomb" | "rocket" | null {
  const combo = ddzCombo(cards);
  return combo?.code === "bomb" || combo?.code === "rocket" ? combo.code : null;
}
