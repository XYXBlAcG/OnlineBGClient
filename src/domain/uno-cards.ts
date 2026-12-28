import { UpstreamRuntime } from "../upstream/runtime";

const cards = new UpstreamRuntime().load(6435);
export const unoColorName = (color: number): string =>
  cards.SV[color] ?? "未知";
export const unoFaceName = (type: number): string =>
  type === 14 ? "万能" : type === 15 ? "+4" : (cards.uj[type] ?? "未知");
export function unoCardFace(card: number): { type: number; color: number } | null {
  if (!Number.isInteger(card) || card < 0 || card >= 108) return null;
  const type: number = cards.Vz(card);
  return { type, color: type > 13 ? 4 : Math.floor(card / 25) };
}
export function unoCardLabel(card: number): string {
  const face = unoCardFace(card);
  if (!face) return "未知";
  const { type, color } = face;
  return type > 13
    ? unoFaceName(type)
    : `${unoColorName(color)} ${unoFaceName(type)}`;
}
