export const POISON_POT_CAP = 13;
export const POISON_POT_WARN_AT = 10;
export const POISON_POT_DANGER_AT = 13;
export const POISON_POT_NAMES = ["红锅", "蓝锅", "紫锅"] as const;
export const POISON_POT_COLORS = ["red", "blue", "purple"] as const;

const POISON_VALUES = [1, 1, 1, 2, 2, 2, 4, 4, 5, 5, 5, 7, 7, 7];

export interface PoisonCardInfo {
  id: number;
  color: number;
  value: number;
  special: boolean;
  colorName: string;
}

export type PoisonPotStatus = "empty" | "safe" | "warning" | "danger";

export interface PoisonPotSummary {
  index: number;
  name: string;
  color: string;
  total: number;
  cap: number;
  remaining: number;
  cards: number[];
  specialCount: number;
  status: PoisonPotStatus;
  statusLabel: string;
}

export function poisonCardInfo(id: number): PoisonCardInfo {
  if (!Number.isInteger(id) || id < 0)
    return { id, color: 0, value: 0, special: false, colorName: "未知" };
  if (id >= 42)
    return { id, color: 0, value: 4, special: true, colorName: "剧毒" };
  const color = Math.floor(id / 14) + 1;
  const value = POISON_VALUES[id % 14] ?? 0;
  return {
    id,
    color,
    value,
    special: false,
    colorName: ["红", "蓝", "紫"][color - 1] ?? "未知",
  };
}

export function poisonPotStatus(total: number): PoisonPotStatus {
  if (!Number.isFinite(total) || total <= 0) return "empty";
  if (total >= POISON_POT_DANGER_AT) return "danger";
  if (total >= POISON_POT_WARN_AT) return "warning";
  return "safe";
}

export function poisonPotStatusLabel(
  status: PoisonPotStatus,
  total: number,
): string {
  if (status === "empty") return "空锅";
  if (status === "safe") return "安全";
  if (status === "warning") return "接近上限";
  return total > POISON_POT_CAP ? "已爆锅" : "危险";
}

export function poisonPotSummary(
  index: number,
  cards: readonly number[] | null | undefined,
): PoisonPotSummary {
  const safeCards = [...(cards ?? [])];
  let total = 0;
  let specialCount = 0;
  for (const card of safeCards) {
    const info = poisonCardInfo(card);
    total += info.value;
    if (info.special) specialCount += 1;
  }
  const status = poisonPotStatus(total);
  return {
    index,
    name: POISON_POT_NAMES[index] ?? `第 ${index + 1} 锅`,
    color: POISON_POT_COLORS[index] ?? "neutral",
    total,
    cap: POISON_POT_CAP,
    remaining: POISON_POT_CAP - total,
    cards: safeCards,
    specialCount,
    status,
    statusLabel: poisonPotStatusLabel(status, total),
  };
}

export function poisonPotSummaries(
  pots: readonly (readonly number[])[] | null | undefined,
): PoisonPotSummary[] {
  return [0, 1, 2].map((index) => poisonPotSummary(index, pots?.[index]));
}
