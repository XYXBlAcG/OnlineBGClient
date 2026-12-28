import { it, expect } from "vitest";
import { cardMoves } from "../src/client/dev/sgs-travel";

const start: Parameters<typeof cardMoves>[1] = {
  playerHandCard: [
    [3, 15],
    [-1, -1],
  ],
  playedCards: [],
  playerEquip: [{}, {}],
  playerJudge: [[], []],
  showCards: [],
};

it("同一回合多张摸牌保留张数，只有自己的牌可定位到手牌", () => {
  const draw = {
    ...start,
    playerHandCard: [
      [3, 6, 15],
      [-1, -1, -1, -1],
    ],
    showCards: [
      { cardId: -1, toPlayerPos: 2, isBack: 1 },
      { cardId: -1, toPlayerPos: 2, isBack: 1 },
      { cardId: 6, toPlayerPos: 1, isBack: 1 },
    ],
  };
  expect(cardMoves(start, draw, 0)).toEqual([
    { kind: "receive", seat: 1 },
    { kind: "receive", seat: 1 },
    { kind: "receive", seat: 0, id: 6 },
  ]);
});
it("移交牌来自武将，未知去向和重复的入手记录不重复播放", () => {
  const next = {
    ...start,
    playerHandCard: [[3, 6, 15], [-1]],
    showCards: [
      { cardId: 6, fromPlayerPos: 2, toPlayerPos: 1, isBack: 1 },
      { cardId: 22, toPlayerPos: 7 },
      { cardId: 15, toPlayerPos: 1 },
    ],
  };
  expect(cardMoves(start, next, 0)).toEqual([
    { kind: "receive", id: 6, seat: 0, from: 1 },
  ]);
  expect(cardMoves(next, next, 0)).toEqual([]);
});
it("响应未完不收牌，只收仍在弃牌堆的明牌", () => {
  const play = {
    ...start,
    showCards: [{ cardId: 38, fromPlayerPos: 1 }],
    playedCards: [38],
  };
  const reply = {
    ...start,
    showCards: [
      { cardId: 38, fromPlayerPos: 0 },
      { cardId: 97, fromPlayerPos: 2 },
      { cardId: 17, isBack: 1 },
    ],
    playedCards: [38, 97],
  };
  expect(cardMoves(play, reply, 0)).toEqual([]);
  expect(cardMoves(reply, { ...start, playedCards: [38, 97, 17] }, 0)).toEqual([
    { kind: "collect", id: 38 },
    { kind: "collect", id: 97 },
  ]);
  expect(cardMoves(reply, { ...start, playedCards: [97] }, 0)).toEqual([
    { kind: "collect", id: 97 },
  ]);
});
it("装备定位到实际显示的栏位，判定牌不算摸牌", () => {
  const next: typeof start = {
    ...start,
    playerEquip: [{ 0: [3, 21], 3: [15, 37] }, {}],
    playerJudge: [[], [[79, 19]]],
    showCards: [
      { cardId: 15, fromPlayerPos: 1, toPlayerPos: 1 },
      { cardId: 79, fromPlayerPos: 1, toPlayerPos: 2 },
    ],
  };
  expect(cardMoves(start, next, 0)).toEqual([
    { kind: "equip", id: 15, seat: 0, from: 0, type: 37, index: 1 },
    { kind: "judge", id: 79, seat: 1, from: 0, type: 19, index: 0 },
  ]);
  expect(cardMoves(next, next, 0)).toEqual([]);
});
