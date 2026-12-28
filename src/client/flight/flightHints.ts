import { flightJumpSummary, flightWeatherEffect } from "../../domain/flight";
import type { FlightMovePreview } from "../../domain/flight";
import type {
  FlightLastEffect,
  FlightView,
  FlightWeather,
} from "../../domain/types";

export interface FlightWeatherHintPlan {
  weather: FlightWeather;
  arrows: 1 | 2;
  yaw: number;
}

export interface FlightPreviewHintPlan {
  weather: FlightWeatherHintPlan | null;
  boost: boolean;
  shield: boolean;
  energyMotes: number;
  jumped: boolean;
  chained: boolean;
  finish: boolean;
}

export const FLIGHT_HINT_SLOTS = {
  weather: { x: 0, z: -0.58, y: 0.4 },
  boost: { x: 0, z: 0.58, y: 0.38 },
  energy: { x: -0.42, z: -0.42, y: 0.3 },
} as const;

export const FLIGHT_HINT_COLORS = {
  tailwind: "#ffd27a",
  headwind: "#8fc9ff",
  crosswind: "#8df0dc",
  storm: "#c2b4ff",
  boost: "#e4f8ff",
  shieldShell: "#8fe3ff",
  shieldBand: "#a9ecff",
  energy: "#a6ffdd",
  energyGlow: "#7ff0c4",
} as const;

/** Arrow meshes point along local +Z; yaw orients them around the landing. */
export function flightWeatherHintYaw(
  weather: FlightWeather,
  slotX: number = FLIGHT_HINT_SLOTS.weather.x,
  slotZ: number = FLIGHT_HINT_SLOTS.weather.z,
): number {
  const outward = Math.atan2(slotX, slotZ);
  const raw =
    weather === "tailwind"
      ? outward
      : weather === "crosswind"
        ? outward + Math.PI / 2
        : outward + Math.PI;
  return Math.atan2(Math.sin(raw), Math.cos(raw));
}

export function flightPreviewHintPlan(
  preview: FlightMovePreview,
): FlightPreviewHintPlan {
  const weatherKind: FlightWeather | null =
    preview.weatherMove === 0
      ? null
      : (preview.weather ??
        (preview.weatherMove > 0
          ? "tailwind"
          : preview.weatherMove <= -2
            ? "storm"
            : "headwind"));
  const jump = preview.jumped ? flightJumpSummary(preview) : null;
  const extraEnergy = Math.max(
    0,
    preview.energyGain - (preview.checkpoint ? 1 : 0),
  );
  return {
    weather: weatherKind
      ? {
          weather: weatherKind,
          arrows: weatherKind === "storm" ? 2 : 1,
          yaw: flightWeatherHintYaw(weatherKind),
        }
      : null,
    boost: preview.boost > 0,
    shield: preview.shielded,
    energyMotes: Math.min(3, extraEnergy),
    jumped: preview.jumped,
    chained: !!jump?.chained,
    finish: preview.finish,
  };
}

export function flightPreviewTokens(preview: FlightMovePreview): string[] {
  const tokens: string[] = [];
  if (preview.returned) tokens.push("返航");
  if (preview.finish) tokens.push("到达");
  const jump = preview.jumped ? flightJumpSummary(preview) : null;
  if (jump) tokens.push(jump.tag);
  if (preview.bounced) tokens.push("反弹");
  if (preview.shielded) tokens.push("护盾抵消");
  if (preview.weatherMove !== 0) {
    const label = preview.weather
      ? flightWeatherEffect(preview.weather).label
      : "天气";
    tokens.push(
      `${label} ${preview.weatherMove > 0 ? "+" : ""}${preview.weatherMove}`,
    );
  }
  if (preview.boost > 0) tokens.push(`加速 +${preview.boost}`);
  if (preview.checkpoint) tokens.push("补给 +1");
  const extraEnergy = Math.max(
    0,
    preview.energyGain - (preview.checkpoint ? 1 : 0),
  );
  if (extraEnergy > 0) tokens.push(`能量 +${extraEnergy}`);
  return tokens;
}

export function flightLandingSummary(preview: FlightMovePreview): string {
  return flightPreviewTokens(preview).join("，");
}

export function flightMobileForecastText(preview: FlightMovePreview): string {
  const tokens = flightPreviewTokens(preview);
  const destination = preview.returned
    ? "返航"
    : preview.finish
      ? "到达"
      : `落点 ${preview.to}`;
  const rest = tokens.filter((token) => token !== "返航" && token !== "到达");
  return `${(preview.plane % 4) + 1} 号 ${destination}${rest.length ? `，${rest.join("，")}` : ""}`;
}

export function flightPreviewFromEffect(
  effect: FlightLastEffect,
): FlightMovePreview {
  const total = effect.base + effect.weatherMove + effect.boost;
  const delta = effect.to - effect.from;
  return {
    plane: effect.plane,
    from: effect.from,
    baseTo: effect.baseTo,
    to: effect.to,
    base: effect.base,
    weather: effect.weather,
    weatherMove: effect.weatherMove,
    boost: effect.boost,
    shielded: effect.shielded,
    energyGain: effect.energyGain,
    checkpoint: effect.checkpoint,
    jumped: effect.from > 0 && delta > total,
    bounced:
      effect.from > 0 &&
      effect.to > 0 &&
      delta !== total &&
      delta <= total,
    returned: effect.from > 0 && effect.to === 0,
    finish: effect.to >= 57,
    point: [0, 0],
  };
}

export interface FlightClassicMove {
  plane: number;
  from: number;
  to: number;
  jumpExtra: number;
  chained: boolean;
  bounced: boolean;
  returned: boolean;
  finish: boolean;
  tokens: string[];
}

/**
 * Classic flight stores the last mover in `lastAirline`: `[plane, from,
 * ...intermediate]` without the final tile, and clears it on the next roll.
 */
export function flightClassicLastMove(view: FlightView): FlightClassicMove | null {
  const airline = view.lastAirline;
  if (!Array.isArray(airline) || airline.length < 2) return null;
  const plane = airline[0];
  const from = airline[1];
  if (
    !Number.isInteger(plane) ||
    plane < 0 ||
    plane >= view.planePositionList.length ||
    typeof from !== "number"
  )
    return null;
  const to = view.planePositionList[plane] ?? 0;
  const route = [...airline.slice(1), to];
  let jumpExtra = 0;
  let hasBackstep = false;
  for (let index = 1; index < route.length; index++) {
    const delta = route[index] - route[index - 1];
    if (delta < 0) hasBackstep = true;
    else if (delta > 1) jumpExtra += delta;
  }
  const returned = from > 0 && to === 0;
  const finish = to >= 57;
  const bounced = !returned && to > 0 && hasBackstep;
  if (returned || bounced) jumpExtra = 0;
  const tokens: string[] = [];
  if (returned) tokens.push("返航");
  if (finish) tokens.push("到达");
  if (jumpExtra > 0) tokens.push(`${jumpExtra > 4 ? "连跳" : "跳"} +${jumpExtra}`);
  if (bounced) tokens.push("反弹");
  return {
    plane,
    from,
    to,
    jumpExtra,
    chained: jumpExtra > 4,
    bounced,
    returned,
    finish,
    tokens,
  };
}

function formatMoveReceipt(input: {
  name?: string;
  plane: number;
  from: number;
  to: number;
  tokens: string[];
}) {
  const name = input.name ? `${input.name} ` : "";
  return `上一手：${name}${(input.plane % 4) + 1} 号机 ${input.from} → ${input.to} 格${input.tokens.length ? `，${input.tokens.join("，")}` : ""}`;
}

export function flightClassicReceipt(
  view: FlightView,
  playerName?: string,
): string | null {
  const move = flightClassicLastMove(view);
  if (!move) return null;
  return formatMoveReceipt({
    name: playerName,
    plane: move.plane,
    from: move.from,
    to: move.to,
    tokens: move.tokens,
  });
}

export function flightStormReceipt(
  effect: FlightLastEffect,
  playerName?: string,
): string {
  return formatMoveReceipt({
    name: playerName,
    plane: effect.plane,
    from: effect.from,
    to: effect.to,
    tokens: flightPreviewTokens(flightPreviewFromEffect(effect)),
  });
}
