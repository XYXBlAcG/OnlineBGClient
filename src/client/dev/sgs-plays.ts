import type { SgsView } from "../../domain/types";

type PublicView = Pick<
  SgsView,
  "hero" | "showCards" | "showLine" | "eventStack"
>;
export interface Origin {
  seat: number;
  targets: number[];
}

// The engine clears fromPlayerPos after one step, even when the original
// card is still face up next to a response. Keep only the current spread.
export function publicOrigins(
  view: PublicView,
  previous = new Map<number, Origin>(),
) {
  const result = new Map<number, Origin>();
  const valid = (i: number) =>
    Number.isInteger(i) && i >= 0 && i < view.hero.length;
  for (const card of view.showCards) {
    if (card.isBack || card.isJudge || card.cardId < 0 || card.toPlayerPos)
      continue;
    const known = previous.get(card.cardId);
    if (!card.fromPlayerPos && known) {
      result.set(card.cardId, known);
      continue;
    }
    // A resolution may arrive with the first snapshot. Only attribute it
    // if the public event names this card. Turn owner and responder differ.
    const event = view.eventStack.find((e) => e.cardIds?.includes(card.cardId));
    const pos = card.fromPlayerPos || event?.playerPos;
    if (!pos || !valid(pos - 1)) continue;
    const targets =
      view.showLine.fromPlayerPos === pos
        ? (view.showLine.toPlayerIds ?? [])
        : event?.playerPos === pos && event.targetPlayerPos
          ? [event.targetPlayerPos - 1]
          : [];
    result.set(card.cardId, {
      seat: pos - 1,
      targets: targets.filter((i) => valid(i) && i !== pos - 1),
    });
  }
  return result;
}

// playedCards is sorted by id, not by time. Prefer the last visible new
// discard. Don't invent an order for a batch that arrives without a reveal.
export function latestDiscard(
  view: Pick<SgsView, "playedCards" | "showCards">,
  previous: { ids: number[]; top?: number },
) {
  const ids = view.playedCards;
  const old = new Set(previous.ids);
  const added = ids.filter((id) => !old.has(id));
  const revealed = view.showCards.filter(
    (c) => !c.isBack && added.includes(c.cardId),
  );
  const top =
    revealed.at(-1)?.cardId ??
    (added.length === 1
      ? added[0]
      : !added.length &&
          previous.top !== undefined &&
          ids.includes(previous.top)
        ? previous.top
        : undefined);
  return { ids, top };
}
