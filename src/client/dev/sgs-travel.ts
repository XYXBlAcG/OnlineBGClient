import type { SgsView } from "../../domain/types";

type Table = Pick<
  SgsView,
  "playerJudge" | "playerHandCard" | "playerEquip" | "playedCards" | "showCards"
>;
type Move =
  | {
      kind: "equip" | "judge";
      seat: number;
      index: number;
      id: number;
      type: number;
      from?: number;
    }
  | { kind: "receive"; seat: number; id?: number; from?: number }
  | { kind: "collect"; id: number };

// Positions on the wire are one-based. In particular -1 is an anonymous
// card, not a stable key: two such draws mean two backs, not one face.
export function cardMoves(
  before: Table | undefined,
  view: Table,
  actor: number,
) {
  const moves: Move[] = [];
  const visible = new Set(view.showCards.map((c) => c.cardId));
  for (const card of before?.showCards ?? []) {
    const id = card.cardId;
    if (
      id >= 0 &&
      !card.isBack &&
      !card.toPlayerPos &&
      !visible.has(id) &&
      view.playedCards.includes(id)
    )
      moves.push({ kind: "collect", id });
  }
  for (const card of view.showCards) {
    if (!card.toPlayerPos) continue;
    const seat = card.toPlayerPos - 1;
    const hand = view.playerHandCard[seat];
    if (!hand) continue;
    const from = card.fromPlayerPos ? card.fromPlayerPos - 1 : undefined;
    const id = card.cardId;
    const judgment = view.playerJudge[seat];
    const delayed = judgment.findIndex(([key]) => key === id);
    if (delayed >= 0) {
      if (
        id >= 0 &&
        !card.isBack &&
        !before?.playerJudge[seat].some(([key]) => key === id)
      )
        moves.push({
          kind: "judge",
          seat,
          index: delayed,
          id,
          type: judgment[delayed][1],
          from,
        });
      continue;
    }
    const equipment = Object.values(view.playerEquip[seat]);
    const index = equipment.findIndex(([key]) => key === id);
    if (index >= 0) {
      if (
        id >= 0 &&
        !card.isBack &&
        !Object.values(before?.playerEquip[seat] ?? {}).some(
          ([key]) => key === id,
        )
      )
        moves.push({
          kind: "equip",
          seat,
          index,
          id,
          type: equipment[index][1],
          from,
        });
    } else if (seat === actor) {
      if (
        id >= 0 &&
        hand.includes(id) &&
        !before?.playerHandCard[seat].includes(id)
      )
        moves.push({ kind: "receive", seat, id, from });
    } else if (card.isBack || hand.includes(id)) {
      // Even a client with extra information renders only backs for rivals.
      moves.push({ kind: "receive", seat, from });
    }
  }
  return moves;
}
