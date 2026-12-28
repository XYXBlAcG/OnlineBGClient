import type { UnoView } from "../../domain/types";

export function seatOrder(count: number, actor: number) {
  return Array.from({ length: count }, (_, i) =>
    actor < 0 ? i : (actor + 1 + i) % count,
  ).filter((i) => i !== actor);
}

// lastOpInfo.opCard is the *previous* top for plays, and may be private
// for draws. Only use the public top and changes in visible hand sizes.
export function tableUpdate(
  view: UnoView,
  before: UnoView | undefined,
  names: string[],
  actor: number,
) {
  const { opType, playerId } = view.lastOpInfo;
  const who = actor === playerId ? "你" : names[playerId];
  const { currentNumber: face, currentD: clockwise } = view;
  if (!view.isStart || !who || !opType) return "";
  if (opType === 4) return who + "漏喊 UNO，罚摸两张";
  if (opType === 3) {
    if (!before) return "";
    const n =
      view.playerCards[playerId].length - before.playerCards[playerId].length;
    return n > 0 ? who + "摸了 " + n + " 张" : who + "跳过本轮";
  }
  const verb = opType === 2 ? "抢出" : "打出";
  if (face === 12)
    return who + "换向，改为" + (clockwise ? "顺时针" : "逆时针");
  if (face === 11) return who + verb + "跳过";
  if (face === 15 || face === 14)
    return (
      who +
      (face === 15 ? "打出 +4，指定" : "将颜色换成") +
      ["红色", "黄色", "绿色", "蓝色"][view.currentColor]
    );
  if (face === 13) return who + verb + " +2";
  return who + verb + " " + (face === 10 ? "任意数" : face);
}

export type HandHighlights = {
  // undefined means "keep the previous highlight", [] means "clear it".
  recent?: number[] | undefined;
  // The card that was on top before this snapshot, for the discard stack.
  beneath?: number | undefined;
};

// New-card and previous-top hints only make sense for a single forward step
// from the same seat. Any seek, replay step, restart or seat switch clears
// them so stale hints cannot survive a jump.
export function handHighlights({
  previous,
  view,
  version,
  actor,
  replay,
  finished,
}: {
  previous?: { view: UnoView; version: number; actor: number } | undefined;
  view: UnoView;
  version: number;
  actor: number;
  replay?: boolean | undefined;
  finished?: boolean | undefined;
}): HandHighlights {
  const last =
    previous &&
    previous.actor === actor &&
    previous.version + 1 === version &&
    !replay
      ? previous.view
      : undefined;
  if (!last?.isStart || !view.isStart || replay)
    return { recent: [], beneath: undefined };
  const beneath = last.topCard !== view.topCard ? last.topCard : undefined;
  if (actor < 0 || finished) return { recent: [], beneath };
  const hand = view.playerCards[actor] ?? [];
  const before = last.playerCards[actor] ?? [];
  const extra = hand.filter((card) => !before.includes(card));
  if (extra.length) return { recent: extra, beneath };
  if (hand.length < before.length || last.waitFor === actor)
    return { recent: [], beneath };
  return { beneath };
}
