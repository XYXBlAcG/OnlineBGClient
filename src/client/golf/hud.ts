import { golfTotal } from "../../domain/golf/rules";
import type { GolfPlayer, GolfState } from "../../domain/golf/types";

export type GolfPhase = GolfState["view"]["phase"];

export function golfLiveTotal(player: GolfPlayer, phase: GolfPhase): number {
  return golfTotal(player) + (phase === "putting" ? player.strokes : 0);
}

export interface GolfLeadSummary {
  actor: number;
  strokes: number;
  total: number;
  lead: string;
  leadKind: "ahead" | "behind" | "even" | "solo";
}

export function golfLeadSummary(
  players: GolfPlayer[],
  actor: number,
  phase: GolfPhase,
): GolfLeadSummary | null {
  const player = players[actor];
  if (!player) return null;
  const total = golfLiveTotal(player, phase);
  const others = players
    .map((item, index) => ({ item, index }))
    .filter(({ index }) => index !== actor)
    .map(({ item }) => golfLiveTotal(item, phase));
  if (!others.length)
    return {
      actor,
      strokes: phase === "putting" ? player.strokes : total,
      total,
      lead: "",
      leadKind: "solo",
    };
  const diff = total - Math.min(...others);
  const lead =
    diff < 0 ? `领先 ${-diff} 杆` : diff > 0 ? `落后 ${diff} 杆` : "平杆";
  return {
    actor,
    strokes: phase === "putting" ? player.strokes : total,
    total,
    lead,
    leadKind: diff < 0 ? "ahead" : diff > 0 ? "behind" : "even",
  };
}
