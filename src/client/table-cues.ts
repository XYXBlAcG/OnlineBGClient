import { UpstreamRuntime } from "../upstream/runtime";
import { CardGuides } from "../domain/card-guide";
import type { GameState } from "../domain/types";
import type { MahjongEvent } from "../domain/mahjong/types";
import { grabEvents } from "./miner/grab-events";
import { ddzSpecial } from "./ddz-table-meta";

// Times in ms, shared by the motion and audio layers. Only the timing scales
// with playback speed; ceramic and paper keep their physical sound.
export const tileTravel = (type: MahjongEvent["type"]) =>
  type === "win" ? 960 : type === "discard" ? 746 : 825;
export const drawAfterPlay = 0.76;
export const cardTravel = (drawing: boolean) => (drawing ? 472 : 536);
export const cardInterval = (count: number) =>
  Math.min(62, 190 / Math.max(1, count - 1));

export type TableEffect =
  | "slide"
  | "pick"
  | "tile"
  | "pong"
  | "kong"
  | "win"
  | "paper"
  | "slap"
  | "cancel"
  | "damage"
  | "cast"
  | "grip"
  | "bank"
  | "haul"
  | "miss"
  | "thaw"
  | "click"
  | "tick";
export type TableCue = {
  kind: TableEffect;
  ms: number;
  level: number;
  pan: number;
};

const runtime = new UpstreamRuntime();
const cards = new CardGuides(runtime);
const { qy: phase } = runtime.load(8655);

export function ddzDealCues(motion: boolean): TableCue[] {
  if (!motion) return [{ kind: "paper", ms: 0, level: 0.44, pan: 0 }];
  return [0, 1, 2, 3].map((index) => ({
    kind: "paper" as const,
    ms: index * 54,
    level: 0.46 - index * 0.04,
    pan: -0.16 + index * 0.11,
  }));
}

export function tableCues(
  previous: GameState,
  next: GameState,
  actor: number,
  motion: boolean,
): TableCue[] {
  const result: TableCue[] = [];
  const add = (kind: TableEffect, ms: number, level = 1, pan = 0) =>
    result.push({ kind, ms, level, pan });
  if (previous.kind === "scmj" && next.kind === "scmj") {
    const { events, sequence } = next.view;
    if (sequence === previous.view.sequence) return [];
    const side = (id: number) =>
      [0, 0.52, 0, -0.52][(id - Math.max(actor, 0) + 4) % 4];
    const play = events.find((e) => e.type !== "exchange" && e.type !== "draw");
    const span = motion && play ? tileTravel(play.type) : 0;
    if (events.some((e) => e.type === "exchange")) add("slide", 0, 0.8);
    if (play) {
      const pan = side(play.actor);
      if (play.type === "discard") {
        if (motion) add("slide", 0, 0.48, pan);
        add("tile", span * 0.94, 1, pan);
      } else {
        const kind =
          play.type === "win" ? "win" : play.type === "kong" ? "kong" : "pong";
        // One impact for all winners, even when multiple players claim the tile.
        add(kind, span * 0.24, 1, pan);
        if (kind !== "win" && motion) add("tile", span * 0.93, 0.56, pan);
      }
    }
    const draw = events.find((e) => e.type === "draw");
    if (draw)
      add(
        "pick",
        motion ? span * drawAfterPlay + 248 : play ? 100 : 0,
        draw.actor === actor ? 0.79 : 0.5,
        side(draw.actor),
      );
  } else if (
    previous.kind === "uno" &&
    next.kind === "uno" &&
    next.view.isStart
  ) {
    const before = previous.view,
      after = next.view;
    if (!before.isStart || before.topCard !== after.topCard) {
      if (motion) add("paper", 25, 0.74);
      add("slap", motion ? cardTravel(false) * 0.82 : 0);
    }
    after.playerCards.forEach((hand, id) => {
      const n = hand.length - before.playerCards[id].length;
      if (n <= 0) return;
      const audible = Math.min(4, n);
      for (let i = 0; i < audible; i++) {
        const delay = i * cardInterval(audible);
        add("paper", delay, (id === actor ? 0.85 : 0.53) / Math.sqrt(audible));
      }
    });
  } else if (previous.kind === "sgs" && next.kind === "sgs") {
    const before = previous.view;
    const after = next.view;
    if (before.stage !== 0 || (after.stage !== 0 && after.stage !== 3))
      return result;
    const seats = after.hero.length;
    const side = (seat: number) => {
      if (seat < 0 || seat >= seats) return 0;
      return (
        Math.sin(((seat - Math.max(0, actor)) / seats) * Math.PI * 2) * 0.52
      );
    };
    const known = new Set([
      ...before.playedCards,
      ...before.showCards
        .filter((c) => !c.toPlayerPos && !c.isBack)
        .map((c) => c.cardId),
    ]);
    // One landing per public play, even when several cards pay a single cost.
    for (const card of after.showCards) {
      if (
        card.isBack ||
        card.isPublic === false ||
        card.cardId < 0 ||
        card.cardId > 200 ||
        card.toPlayerPos ||
        known.has(card.cardId)
      )
        continue;
      const type =
        typeof card.realType === "number" && card.realType >= 0
          ? card.realType
          : cards.typeOf(card.cardId);
      if (type === null) continue;
      const pan = side(
        (card.fromPlayerPos ||
          after.eventStack.find((e) => e.cardIds?.includes(card.cardId))
            ?.playerPos ||
          0) - 1,
      );
      if (card.isJudge) add("paper", 0, 0.56, pan);
      else {
        if (motion) add("paper", 0, 0.62, pan);
        add(
          before.dcdType !== phase.DISCARD_CARD && (type === 3 || type === 6)
            ? "cancel"
            : "slap",
          motion ? 300 : 0,
          0.88,
          pan,
        );
      }
      break;
    }
    after.playerBlood.forEach((blood, seat) => {
      const loss = before.playerBlood[seat] - blood;
      if (loss > 0)
        add(
          "damage",
          motion ? 54 : 0,
          Math.min(1, 0.68 + loss * 0.12),
          side(seat),
        );
    });
  } else if (previous.kind === "ddz" && next.kind === "ddz") {
    const before = previous.view;
    const after = next.view;
    if (after.state === 0) {
      const dealt =
        before.isFinish &&
        after.playerRestCardCounts[1] === 17 &&
        after.playerRestCardCounts[2] === 17;
      if (dealt)
        for (const cue of ddzDealCues(motion))
          add(cue.kind, cue.ms, cue.level, cue.pan);
      return result;
    }
    if (before.state === 0) {
      const reveal = motion ? [0, 86, 172] : [0];
      reveal.forEach((ms, index) =>
        add("paper", ms, 0.46 - index * 0.03, index % 2 ? 0.1 : -0.1),
      );
      if (motion) add("slap", 318, 0.32);
      return result;
    }
    if (!before.isFinish) {
      let playedSeat = -1;
      for (let seat = 1; seat <= 3; seat++)
        if (
          (after.playerRestCardCounts[seat] ?? 0) <
          (before.playerRestCardCounts[seat] ?? 0)
        )
          playedSeat = seat;
      if (playedSeat > 0 && after.lastCards.length) {
        const relative = (playedSeat - 1 - Math.max(0, actor) + 3) % 3;
        const pan = relative === 0 ? 0 : relative === 1 ? 0.46 : -0.46;
        const special = ddzSpecial(after.lastCards);
        if (motion)
          add("paper", 0, after.lastCards.length > 2 ? 0.56 : 0.62, pan);
        add("slap", motion ? 292 : 0, special ? 0.95 : 0.84, pan);
        if (special) {
          if (motion) add("slap", 110, 0.45, pan);
          add("slap", motion ? 438 : 0, 0.58, pan);
        }
      }
      if (after.isFinish) add("win", 0, 0.95);
    }
  } else if (previous.kind === "miner" && next.kind === "miner") {
    const before = previous.view;
    const after = next.view;
    // Gripping an ore changes the hook without appending a log entry.
    const events = grabEvents(before, after);
    if (
      before.phase === "live" &&
      after.phase === "live" &&
      before.node?.id === after.node?.id &&
      before.players[actor]?.hook.phase === "swing" &&
      after.players[actor]?.hook.phase === "shoot"
    )
      add("cast", 0, 0.65);
    if (!events.length) return result;
    // Every miner cue is one short physical contact. Several hits on the same
    // tick are attenuated together so a full table cannot stack into clipping.
    const damp = 1 / Math.sqrt(events.length);
    const base = {
      grip: 0.85,
      bank: 0.9,
      haul: 1,
      miss: 0.58,
      thaw: 0.72,
    };
    for (const event of events) {
      const own = event.seat === actor;
      const pivot = after.players[event.seat]?.hook.pivotX;
      const pan = own
        ? 0
        : typeof pivot === "number" && Number.isFinite(pivot)
          ? Math.max(-1, Math.min(1, (pivot - 0.5) * 1.04))
          : 0;
      add(event.kind, 0, base[event.kind] * (own ? 1 : 0.55) * damp, pan);
    }
  }
  return result;
}

// Impulse responses of a hard tile edge and a softer table top, excited
// by short bursts of filtered noise. No external recordings or samples.
export function contactNoise(kind: TableEffect, rate: number) {
  const miner =
    kind === "cast" ||
    kind === "grip" ||
    kind === "bank" ||
    kind === "haul" ||
    kind === "miss" ||
    kind === "thaw";
  const samples = new Float32Array(
    Math.ceil(
      rate *
        (kind === "win" ? 0.56 : kind === "kong" ? 0.31 : miner ? 0.13 : 0.235),
    ),
  );
  let seed = 982451653;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }
  function burst(
    ms: number,
    length: number,
    level: number,
    cutoff: number,
    attack: number,
  ) {
    const start = Math.floor((ms * rate) / 1000),
      size = Math.floor((length * rate) / 1000);
    let low = 0,
      bass = 0;
    const a = 1 - Math.exp((-2 * Math.PI * cutoff) / rate);
    for (let i = 0; i < size && start + i < samples.length; i++) {
      const t = i / size;
      low += a * (noise() - low);
      bass += a * 0.22 * (low - bass);
      samples[start + i] +=
        level * (low - bass) * Math.min(1, t / attack) * (1 - t) ** 2;
    }
  }
  function hit(ms: number, power: number, hardness: number) {
    burst(ms, 13, power * 0.36, 8800, 0.025);
    const start = Math.floor((ms * rate) / 1000);
    for (const [hz, decay, level] of [
      [275, 79, 0.42],
      [947, 37, 0.23],
      [2173, 29, 0.32],
      [3691, 19, 0.14],
    ]) {
      const w = (2 * Math.PI * hz * hardness) / rate;
      const damping = Math.exp(-4200 / (rate * decay));
      let v = 0,
        z = 0;
      const c = 2 * damping * Math.cos(w);
      for (
        let i = 0;
        i < (rate * decay) / 1000 && i + start < samples.length;
        i++
      ) {
        const next =
          c * v - damping * damping * z + (i === 0 ? Math.sin(w) : 0);
        z = v;
        v = next;
        samples[i + start] += power * level * v;
      }
    }
  }
  switch (kind) {
    case "paper":
      burst(0, 154, 0.46, 5600, 0.34);
      burst(36, 78, 0.33, 9400, 0.19);
      burst(95, 47, 0.2, 3800, 0.1);
      break;
    case "slap":
      burst(0, 63, 0.66, 6300, 0.035);
      burst(6, 114, 1.46, 820, 0.04);
      burst(21, 36, 0.27, 5900, 0.04);
      break;
    case "slide":
      burst(0, 193, 0.47, 2450, 0.28);
      burst(19, 78, 0.2, 6300, 0.15);
      break;
    case "pick":
      hit(0, 0.76, 1.14);
      hit(29, 0.24, 1.22);
      break;
    case "tile":
      hit(0, 0.95, 0.91);
      hit(15, 0.35, 1.03);
      burst(4, 108, 0.56, 530, 0.04);
      break;
    case "pong":
      hit(0, 1, 1.1);
      hit(57, 0.77, 0.95);
      break;
    case "kong":
      hit(0, 1.1, 0.84);
      hit(37, 0.61, 1.12);
      hit(97, 0.86, 0.87);
      hit(131, 0.29, 1.02);
      break;
    case "win":
      burst(0, 425, 0.8, 1850, 0.16);
      hit(0, 1.12, 0.83);
      burst(8, 290, 1.23, 420, 0.05);
      for (let i = 0; i < 13; i++)
        hit(
          34 + i * 21 + noise() * 10,
          0.58 * (1 - i / 14),
          1 + noise() * 0.28,
        );
      break;
    case "cancel":
      // Brushed deflection: a dry edge tick followed by a short cloth slide.
      burst(0, 44, 0.72, 8200, 0.02);
      burst(5, 118, 0.86, 760, 0.045);
      burst(21, 62, 0.24, 4600, 0.05);
      break;
    case "damage":
      // Body impact: one hard attack, a low thump, no pitched tail.
      burst(0, 38, 0.92, 7600, 0.018);
      burst(3, 146, 1.18, 480, 0.04);
      burst(16, 70, 0.33, 3600, 0.05);
      break;
    case "cast":
      // Latch release followed by a short rush of rope.
      burst(0, 17, 0.64, 6200, 0.025);
      burst(4, 121, 0.87, 1970, 0.18);
      burst(28, 63, 0.38, 5100, 0.09);
      break;
    case "grip":
      // Hook bite: a dry metal click against rope, no ringing pitch.
      burst(0, 22, 0.78, 9600, 0.012);
      burst(6, 42, 0.46, 2700, 0.03);
      burst(15, 25, 0.2, 7200, 0.02);
      burst(1, 112, 1.45, 530, 0.035);
      break;
    case "bank":
      // Coins settling: two tiny high ticks and a soft cloth drop.
      burst(0, 17, 0.62, 9400, 0.008);
      burst(5, 41, 0.42, 6600, 0.012);
      burst(20, 33, 0.24, 8400, 0.02);
      break;
    case "haul":
      // Ratchet pawl on the beat: four short teeth over one low load.
      burst(0, 58, 0.34, 330, 0.025);
      burst(0, 15, 0.7, 9000, 0.006);
      burst(23, 13, 0.56, 8200, 0.006);
      burst(46, 12, 0.45, 7600, 0.006);
      burst(68, 11, 0.36, 7000, 0.006);
      break;
    case "miss":
      // Slack rope: a quiet, dull give with no bright attack.
      burst(0, 48, 0.36, 520, 0.03);
      burst(8, 27, 0.18, 1600, 0.03);
      break;
    case "thaw":
      // Ice giving way: a crisp crack, then a short wet crumble.
      burst(0, 21, 0.64, 9800, 0.005);
      burst(7, 51, 0.42, 4700, 0.018);
      burst(27, 36, 0.22, 2500, 0.03);
      break;
    case "click":
      // Brass button: a dry contact tick with a brief metallic ring.
      burst(0, 10, 0.5, 9200, 0.012);
      hit(0, 0.42, 1.66);
      hit(17, 0.14, 1.74);
      break;
    case "tick":
      // Countdown: a quiet lacquer knock, shorter than the landing slap.
      burst(0, 14, 0.34, 7200, 0.02);
      hit(0, 0.38, 1.16);
      break;
  }
  return samples;
}
