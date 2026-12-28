import { describe, expect, it } from "vitest";
import { tableCues } from "../src/client/table-cues";
import { grabEvents } from "../src/client/miner/grab-events";
import type {
  MinerHook,
  MinerMineNode,
  MinerObject,
  MinerPlayerView,
  MinerView,
} from "../src/domain/miner/types";

const hook = (over: Partial<MinerHook> = {}): MinerHook => ({
  phase: "swing",
  angle: 0,
  pivotX: 0,
  direction: 1,
  length: 0,
  targetId: null,
  nextBeatTick: 0,
  ...over,
});
const ore = (id: string, over: Partial<MinerObject> = {}): MinerObject => ({
  id,
  kind: "goldSmall",
  x: 0,
  y: 0,
  radius: 0.035,
  value: 10,
  weight: 1,
  hookedBy: null,
  removed: false,
  frozen: false,
  phantom: false,
  ...over,
});
const player = (
  seat: number,
  over: Partial<MinerPlayerView> = {},
): MinerPlayerView => ({
  seat,
  character: "miner",
  score: 0,
  coins: 0,
  specialCharge: 0,
  specialTicks: 0,
  items: {},
  hook: hook(),
  strengthTicks: 0,
  ropeNext: false,
  lucky: false,
  rockBook: false,
  luckyStartUsed: false,
  lastCatch: "",
  ...over,
});
const mine = (objects: MinerObject[]): MinerMineNode => ({
  id: "n1",
  sourceKind: "battle",
  scene: "mine",
  name: "M",
  objects,
  mechanics: [],
  durationMs: 0,
  timeLeftMs: 0,
  waterLevel: 0,
  crittersStoppedTicks: 0,
  freezeTicks: 0,
});
const view = (
  objects: MinerObject[],
  players: MinerPlayerView[],
  over: Partial<MinerView> = {},
): MinerView => ({
  phase: "live",
  shopOffers: [],
  shopRefreshes: 0,
  map: [],
  floor: 1,
  current: "n1",
  path: [],
  node: mine(objects),
  votes: {},
  characterChoices: {},
  ready: [],
  shopSpinsUsed: [],
  teamGambleUsed: false,
  perkOffers: [],
  perkBought: false,
  perks: [],
  players,
  mode: "friendly",
  teamQuota: 0,
  teamScore: 0,
  matchLevels: 1,
  levelsPlayed: 1,
  teams: [],
  teamScores: [0, 0],
  lives: 1,
  levelTarget: 0,
  levelScore: 0,
  tick: 1,
  log: [],
  sequence: 1,
  ...over,
});

describe("grabEvents", () => {
  it("banks simultaneous catches and only the matching bonus", () => {
    const before = view(
      [ore("a", { hookedBy: 0 }), ore("b", { hookedBy: 1 })],
      [player(0), player(1)],
      { tick: 5 },
    );
    const after = view(
      [
        ore("a", { hookedBy: 0, removed: true }),
        ore("b", { hookedBy: 1, removed: true }),
      ],
      [player(0, { score: 20 }), player(1, { score: 30 })],
      {
        tick: 6,
        lastAction: { id: 9, actor: 1, kind: "relay", text: "", bonus: 5 },
      },
    );
    expect(grabEvents(before, after)).toEqual([
      {
        kind: "bank",
        seat: 0,
        ore: expect.objectContaining({ id: "a" }),
        amount: 20,
      },
      {
        kind: "bank",
        seat: 1,
        ore: expect.objectContaining({ id: "b" }),
        amount: 30,
        bonus: 5,
      },
    ]);
  });

  it("ignores a repeated snapshot", () => {
    const snapshot = view(
      [ore("a", { hookedBy: 0 })],
      [player(0, { score: 10, hook: hook({ phase: "reel", targetId: "a" }) })],
      { tick: 3, lastAction: { id: 4, actor: 0, kind: "haul", text: "" } },
    );
    expect(grabEvents(snapshot, structuredClone(snapshot))).toEqual([]);
  });

  it("grips a newly bound live object but not removed TNT", () => {
    const gold = ore("g", { hookedBy: 0 });
    expect(
      grabEvents(
        view([gold], [player(0)], { tick: 1 }),
        view(
          [gold],
          [player(0, { hook: hook({ phase: "reel", targetId: "g" }) })],
          { tick: 2 },
        ),
      ),
    ).toEqual([{ kind: "grip", seat: 0, ore: gold }]);

    expect(
      grabEvents(
        view([ore("tnt", { kind: "tnt" })], [player(0)], { tick: 1 }),
        view(
          [ore("tnt", { kind: "tnt", removed: true })],
          [player(0, { hook: hook({ phase: "reel", targetId: "tnt" }) })],
          { tick: 2 },
        ),
      ),
    ).toEqual([]);
  });

  it("distinguishes a valid haul from a missed beat", () => {
    const before = view(
      [ore("a", { hookedBy: 0 })],
      [
        player(0, {
          hook: hook({
            phase: "reel",
            targetId: "a",
            length: 0.52,
            nextBeatTick: 10,
          }),
        }),
      ],
      { tick: 10 },
    );
    const after = (nextBeatTick: number) =>
      view(
        [ore("a", { hookedBy: 0 })],
        [
          player(0, {
            hook: hook({
              phase: "reel",
              targetId: "a",
              length: 0.34,
              nextBeatTick,
            }),
          }),
        ],
        { tick: 11, lastAction: { id: 2, actor: 0, kind: "haul", text: "" } },
      );
    expect(grabEvents(before, after(10))).toEqual([{ kind: "miss", seat: 0 }]);
    expect(grabEvents(before, after(11))).toEqual([{ kind: "haul", seat: 0 }]);
  });
  it("plays a grip even without a new log line, and skips stale or unrelated frames", () => {
    const before = view([ore("a")], [player(0)]);
    const after = view(
      [ore("a", { hookedBy: 0 })],
      [player(0, { hook: hook({ phase: "reel", targetId: "a" }) })],
      { tick: 2 },
    );
    const state = (v: MinerView) => ({ kind: "miner" as const, view: v });
    expect(
      tableCues(state(before), state(after), 0, true).map((c) => c.kind),
    ).toEqual(["grip"]);
    expect(grabEvents(before, { ...after, tick: 5 })).toEqual([]);
    expect(
      grabEvents(before, { ...after, node: { ...after.node!, id: "other" } }),
    ).toEqual([]);
    expect(
      grabEvents(before, { ...after, node: { ...after.node!, scene: "shop" } }),
    ).toEqual([]);
  });

  it("only releases the local winch once and keeps peer sounds spatial", () => {
    const state = (v: MinerView) => ({ kind: "miner" as const, view: v });
    const before = state(view([], [player(0), player(1)]));
    const cast = state(
      view(
        [],
        [
          player(0),
          player(1, { hook: hook({ phase: "shoot", pivotX: 0.86 }) }),
        ],
      ),
    );
    expect(tableCues(before, cast, 1, true).map((c) => c.kind)).toEqual([
      "cast",
    ]);
    expect(tableCues(cast, cast, 1, true)).toEqual([]);
    expect(tableCues(before, cast, 0, true)).toEqual([]);
    const caught = state(
      view(
        [ore("gold", { hookedBy: 1 })],
        [
          player(0),
          player(1, {
            hook: hook({ phase: "reel", targetId: "gold", pivotX: 0.86 }),
          }),
        ],
      ),
    );
    const peer = tableCues(cast, caught, 0, true)[0];
    expect(peer.pan).toBeGreaterThan(0);
    expect(peer.level).toBeLessThan(tableCues(cast, caught, 1, true)[0].level);
  });

  it("only shows ice shattering on contact, never on time freeze ending", () => {
    const before = view([ore("ice", { frozen: true })], [player(0)]);
    const after = view([ore("ice")], [player(0)], {
      tick: 2,
      lastAction: { id: 4, actor: 0, kind: "thaw", text: "" },
    });
    expect(grabEvents(before, after)).toEqual([
      { kind: "thaw", seat: 0, ore: after.node!.objects[0] },
    ]);
    before.node!.freezeTicks = 1;
    before.node!.objects[0].frozen = false;
    expect(grabEvents(before, after)).toEqual([]);
  });
  it("keeps both confirmed hauls when two players act before the next paint", () => {
    const crew = (beat: number, length: number) =>
      [0, 1].map((seat) =>
        player(seat, {
          hook: hook({
            phase: "reel",
            targetId: "ore" + seat,
            length,
            nextBeatTick: beat,
          }),
        }),
      );
    const before = view([], crew(10, 0.56), { tick: 10 });
    const after = view([], crew(16, 0.38), {
      tick: 10,
      lastAction: { id: 11, actor: 1, kind: "haul", text: "" },
    });
    expect(grabEvents(before, after)).toEqual([
      { kind: "haul", seat: 0 },
      { kind: "haul", seat: 1 },
    ]);
    expect(
      grabEvents(
        { ...before, tick: 11 },
        { ...after, tick: 12, lastAction: undefined },
      ),
    ).toEqual([]);
  });
});
