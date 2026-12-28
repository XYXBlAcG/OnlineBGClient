import { expect, it } from "vitest";
import { publicOrigins, latestDiscard } from "../src/client/dev/sgs-plays";

const opening = {
  hero: [8, 14, 6, 9, 15],
  showCards: [{ cardId: 38, fromPlayerPos: 1 }],
  showLine: { fromPlayerPos: 1, toPlayerIds: [1] },
  eventStack: [],
};

it("闪响应后仍把杀归到原武将，保留原目标", () => {
  const previous = publicOrigins(opening);
  const next = publicOrigins(
    {
      ...opening,
      showCards: [
        { cardId: 38, fromPlayerPos: 0 },
        { cardId: 97, fromPlayerPos: 2 },
      ],
      showLine: {},
    },
    previous,
  );
  expect([...next]).toEqual([
    [38, { seat: 0, targets: [1] }],
    [97, { seat: 1, targets: [] }],
  ]);
  expect(publicOrigins({ ...opening, showCards: [] }, next).size).toBe(0);
});
it("合并结算时只使用含同一张牌的公开事件", () => {
  const next = publicOrigins({
    ...opening,
    showCards: [{ cardId: 57, fromPlayerPos: 0 }, { cardId: 11 }],
    showLine: {},
    eventStack: [
      { eventType: 7, cardIds: [57], playerPos: 2, targetPlayerPos: 1 },
    ],
  });
  expect([...next]).toEqual([[57, { seat: 1, targets: [0] }]]);
});
it("暗牌、判定、移动的牌和无效座次不标为出牌", () => {
  const cards = [
    { cardId: -1 },
    { cardId: 38, isBack: 1 },
    { cardId: 39, isJudge: 1 },
    { cardId: 40, toPlayerPos: 2 },
    { cardId: 41, fromPlayerPos: 9 },
  ];
  expect(
    publicOrigins(
      { ...opening, showCards: cards.map((c) => ({ fromPlayerPos: 1, ...c })) },
      publicOrigins(opening),
    ).size,
  ).toBe(0);
});
it("群体牌保留每个可见目标，目标座次从零开始", () => {
  const next = publicOrigins({
    ...opening,
    showCards: [{ cardId: 83, fromPlayerPos: 3 }],
    showLine: { fromPlayerPos: 3, toPlayerIds: [0, 1, 3, 4] },
  });
  expect(next.get(83)).toEqual({ seat: 2, targets: [0, 1, 3, 4] });
});

it("弃牌堆按新入堆的牌更新，不能把最大编号当成最新的牌", () => {
  const duel = latestDiscard(
    { playedCards: [38, 57, 97], showCards: [{ cardId: 57 }] },
    { ids: [38, 97], top: 97 },
  );
  expect(duel.top).toBe(57);
  expect(
    latestDiscard({ playedCards: duel.ids, showCards: [] }, duel).top,
  ).toBe(57);
  expect(
    latestDiscard({ playedCards: [], showCards: [] }, duel).top,
  ).toBeUndefined();
  expect(
    latestDiscard({ playedCards: [1, 2], showCards: [] }, { ids: [] }).top,
  ).toBeUndefined();
});
