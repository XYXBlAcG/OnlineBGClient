import { expect, it, vi } from "vitest";
import type { GameState } from "../src/domain/types";
import { GameEngine } from "../src/domain/engine";
import { gameMotionEvents } from "../src/client/game-motion-events";
import { CuePlayer } from "../src/client/sound";
import {
  cardInterval,
  cardTravel,
  contactNoise,
  tableCues,
  tileTravel,
  type TableEffect,
} from "../src/client/table-cues";

it("麻将落牌在下家摸牌之前，重复快照静音，减弱动画时直接落牌", () => {
  const state = new GameEngine().create("scmj", 4, "tiles");
  if (state.kind !== "scmj") throw Error();
  const next = structuredClone(state);
  next.view.events = [
    { type: "discard", actor: 3, tiles: [15] },
    { type: "draw", actor: 0, tiles: [-1] },
  ];
  expect(tableCues(state, next, 0, true)).toEqual([]);
  next.view.sequence++;
  const sounds = tableCues(state, next, 0, true);
  expect(sounds.map((c) => c.kind)).toEqual(["slide", "tile", "pick"]);
  expect(sounds[1].pan).toBeLessThan(0);
  expect(sounds[1].ms).toBeCloseTo(tileTravel("discard") * 0.94);
  expect(sounds[2].ms).toBeGreaterThan(sounds[1].ms);
  expect(tableCues(state, next, 0, false)[0]).toMatchObject({
    kind: "tile",
    ms: 0,
  });
  next.view.events = [
    { type: "win", actor: 1, from: 3, tiles: [15] },
    { type: "win", actor: 2, from: 3, tiles: [15] },
  ];
  expect(tableCues(state, next, 0, true).map((c) => c.kind)).toEqual(["win"]);
});

it("UNO 首张从牌库翻开，叠加罚摸不截断，旁观者只看到牌背", () => {
  const state = new GameEngine().create("uno", 4, "penalty");
  if (state.kind !== "uno") throw Error();
  const deal = structuredClone(state);
  state.view.isStart = false;
  deal.view.isStart = true;
  deal.view.topCard = 5;
  expect(gameMotionEvents(state, deal, 0)).toContainEqual(
    expect.objectContaining({
      type: "card",
      source: '[data-motion-zone="uno.deck"]',
      card: 5,
    }),
  );
  const next = structuredClone(deal);
  deal.view.playerCards[0] = [19];
  next.view.playerCards[0] = [19, 0, 1, 2, 3, 4, 6, 7, 8];
  const own = gameMotionEvents(deal, next, 0);
  expect(own).toHaveLength(8);
  expect(own.every((e) => e.type === "draw" && e.reveal)).toBe(true);
  const hidden = gameMotionEvents(deal, next, -1);
  expect(hidden).toHaveLength(8);
  expect(
    hidden.every((e) => e.type === "draw" && !e.reveal && !("card" in e)),
  ).toBe(true);
  expect(
    (own.length - 1) * cardInterval(own.length) + cardTravel(true),
  ).toBeLessThan(700);
  expect(tableCues(next, next, 0, true)).toEqual([]);
  expect(tableCues(deal, next, 0, true)).toEqual(
    tableCues(
      deal,
      {
        ...next,
        view: {
          ...next.view,
          playerCards: next.view.playerCards.map((h) => h.map(() => -1)),
        },
      },
      0,
      true,
    ),
  );
});

type SgsViewStub = {
  dcdType?: number;
  stage?: number;
  hero?: number[];
  showCards?: Record<string, unknown>[];
  showLine?: Record<string, unknown>;
  eventStack?: Record<string, unknown>[];
  playedCards?: number[];
  playerBlood?: number[];
};
const sgs = (view: SgsViewStub): GameState =>
  ({ kind: "sgs", view }) as unknown as GameState;
const battle = (view: SgsViewStub = {}): SgsViewStub => ({
  stage: 0,
  hero: [8, 14, 6, 9, 15],
  showCards: [],
  showLine: {},
  eventStack: [],
  playedCards: [],
  playerBlood: [4, 4, 4, 4, 4],
  ...view,
});

it("三国杀只把新增的公开牌响一次，暗牌、移动牌、重复项静音", () => {
  const before = sgs(battle());
  const next = sgs(
    battle({
      showCards: [
        { cardId: 38, fromPlayerPos: 3 },
        { cardId: 38, fromPlayerPos: 3 },
        { cardId: 39, fromPlayerPos: 2, isBack: 1 },
        { cardId: 40, fromPlayerPos: 2, toPlayerPos: 1 },
        { cardId: 43, fromPlayerPos: 1, isPublic: false },
      ],
      playedCards: [38],
    }),
  );
  const cues = tableCues(before, next, 0, true);
  expect(cues.filter((c) => c.kind === "slap")).toHaveLength(1);
  expect(cues.filter((c) => c.kind === "paper")).toHaveLength(1);
  expect(tableCues(next, next, 0, true)).toEqual([]);
  const later = sgs(
    battle({
      showCards: [
        { cardId: 38, fromPlayerPos: 3 },
        { cardId: 41, fromPlayerPos: 1 },
      ],
      playedCards: [38, 41],
    }),
  );
  expect(
    tableCues(next, later, 0, true).filter((c) => c.kind === "slap"),
  ).toHaveLength(1);
});

it("选将和非战斗帧不发声，公开判定牌只翻纸不落桌", () => {
  const before = sgs(battle({ stage: 1 }));
  const next = sgs(
    battle({ stage: 1, showCards: [{ cardId: 38, fromPlayerPos: 1 }] }),
  );
  expect(tableCues(before, next, 0, true)).toEqual([]);
  expect(
    tableCues(
      sgs(battle()),
      sgs(battle({ stage: 1, showCards: [{ cardId: 38, fromPlayerPos: 1 }] })),
      0,
      true,
    ),
  ).toEqual([]);
  const judge = sgs(battle({ showCards: [{ cardId: 55, isJudge: 1 }] }));
  expect(tableCues(sgs(battle()), judge, 0, true).map((c) => c.kind)).toEqual([
    "paper",
  ]);
});

it("闪与无懈使用短促抵消噪声，不出音乐", () => {
  const before = sgs(battle());
  for (const cardId of [97, 1]) {
    const response = sgs(
      battle({
        showCards: [{ cardId, fromPlayerPos: 2 }],
        eventStack: [{ eventType: 0, cardIds: [cardId], playerPos: 2 }],
      }),
    );
    expect(tableCues(before, response, 0, true).map((c) => c.kind)).toEqual([
      "paper",
      "cancel",
    ]);
  }
});

it("等待响应不提前扣血，投影血量真实下降才响一次", () => {
  const before = sgs(battle());
  const waiting = sgs(
    battle({
      eventStack: [
        {
          eventType: 1,
          playerPos: 1,
          targetPlayerPos: 2,
          damagedPlayerPos: 2,
        },
      ],
    }),
  );
  expect(tableCues(before, waiting, 0, true)).toEqual([]);

  const pending = sgs(
    battle({
      showCards: [{ cardId: 38, fromPlayerPos: 0 }],
      eventStack: [
        { eventType: 1, cardIds: [38], playerPos: 0, targetPlayerPos: 2 },
      ],
    }),
  );
  const intent = tableCues(before, pending, 0, true);
  expect(intent.some((c) => c.kind === "damage")).toBe(false);
  expect(intent.some((c) => c.kind === "slap")).toBe(true);

  const hurt = sgs(
    battle({
      playerBlood: [4, 4, 2, 4, 4],
      eventStack: [{ eventType: 1, playerPos: 0, targetPlayerPos: 2 }],
    }),
  );
  const damage = tableCues(before, hurt, 0, true).filter(
    (c) => c.kind === "damage",
  );
  expect(damage).toHaveLength(1);
  expect(damage[0].pan).toBeGreaterThan(0);
  expect(damage[0].ms).toBeGreaterThan(0);
});

it("材质音效具有短促起音、衰减和余量", () => {
  const names: TableEffect[] = [
    "pick",
    "slide",
    "tile",
    "pong",
    "kong",
    "win",
    "paper",
    "slap",
    "cancel",
    "damage",
  ];
  for (const kind of names)
    for (const rate of [44100, 48000]) {
      const samples = contactNoise(kind, rate);
      expect(samples.length / rate).toBeLessThan(0.6);
      const peak = samples.reduce((a, b) => Math.max(a, Math.abs(b)), 0);
      expect(peak).toBeGreaterThan(0.05);
      expect(peak * 0.64).toBeLessThan(1);
      expect(samples.at(-1)).toBeCloseTo(0, 4);
    }
});

it("矿工事件音效短促有限、非静音，只有一次性噪声", () => {
  const names: TableEffect[] = ["cast", "grip", "bank", "haul", "miss", "thaw"];
  for (const kind of names)
    for (const rate of [44100, 48000]) {
      const samples = contactNoise(kind, rate);
      expect(samples.length / rate).toBeLessThanOrEqual(0.1301);
      let peak = 0;
      let energy = 0;
      for (const sample of samples) {
        peak = Math.max(peak, Math.abs(sample));
        energy += sample * sample;
      }
      expect(Number.isFinite(energy)).toBe(true);
      expect(peak).toBeGreaterThan(0.02);
      expect(energy).toBeGreaterThan(0);
      expect(samples.at(-1)).toBeCloseTo(0, 3);
    }
});

it("静音不创建音源，停止时撤销未到的落牌声，连麦压低音量", async () => {
  const source = { connect: vi.fn(), start: vi.fn(), stop: vi.fn() },
    gain = { connect: vi.fn(), gain: { value: 0 } };
  const ctx = {
    state: "running",
    currentTime: 10,
    sampleRate: 44100,
    createBuffer: () => ({ getChannelData: () => new Float32Array(44100) }),
    createBufferSource: vi.fn(() => source),
    createGain: () => gain,
  };
  const player = new CuePlayer(() => ctx as unknown as AudioContext);
  await player.unlock();
  const notes = [{ kind: "tile" as const, level: 1, ms: 500, pan: 0 }];
  player.contacts(notes, 0);
  expect(ctx.createBufferSource).not.toHaveBeenCalled();
  player.setDucked(true);
  const stop = player.contacts(notes, 0.5, 2);
  expect(gain.gain.value).toBeCloseTo(0.08);
  expect(source.start).toHaveBeenCalledWith(10.25);
  stop?.();
  stop?.();
  expect(source.stop).toHaveBeenCalledTimes(1);
});

it("三国杀刚摸到的牌可以立即打出，弃置闪不会播放抵消声", () => {
  const draw = sgs(
    battle({ showCards: [{ cardId: 97, isBack: 1, toPlayerPos: 1 }] }),
  );
  const play = sgs(
    battle({ showCards: [{ cardId: 97, fromPlayerPos: 1, realType: 3 }] }),
  );
  expect(tableCues(draw, play, 0, false).map((c) => c.kind)).toEqual([
    "cancel",
  ]);
  const discard = sgs(battle({ dcdType: 2 }));
  expect(tableCues(discard, play, 0, false).map((c) => c.kind)).toEqual([
    "slap",
  ]);
});
