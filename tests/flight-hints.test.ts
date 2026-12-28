import React from "react";
import { renderToString } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { GameEngine } from "../src/domain/engine";
import { flightMovePreview } from "../src/domain/flight";
import type { FlightMovePreview } from "../src/domain/flight";
import type { FlightLastEffect, FlightView, FlightWeather } from "../src/domain/types";
import { Room } from "../src/domain/room";

const device = vi.hoisted(() => ({ mobile: false }));
vi.mock("../src/client/use-mobile", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/client/use-mobile")>()),
  useMobile: () => device.mobile,
}));
afterEach(() => {
  device.mobile = false;
});

import { FlightSpecialPanel } from "../src/client/flight/FlightSpecialPanel";
import {
  FLIGHT_HINT_SLOTS,
  flightClassicLastMove,
  flightClassicReceipt,
  flightLandingSummary,
  flightMobileForecastText,
  flightPreviewFromEffect,
  flightPreviewHintPlan,
  flightPreviewTokens,
  flightStormReceipt,
  flightWeatherHintYaw,
} from "../src/client/flight/flightHints";

function preview(
  overrides: Partial<FlightMovePreview> = {},
): FlightMovePreview {
  return {
    plane: 0,
    from: 10,
    baseTo: 15,
    to: 15,
    base: 5,
    weatherMove: 0,
    boost: 0,
    shielded: false,
    energyGain: 0,
    checkpoint: false,
    jumped: false,
    bounced: false,
    returned: false,
    finish: false,
    point: [0, 0],
    ...overrides,
  };
}

function stormAfterMove(
  weather: FlightWeather,
  plane: number,
  position: number,
  dice: number,
  mutate?: (view: FlightView) => void,
) {
  const engine = new GameEngine();
  const state = engine.create("fxq", 2, `hints-${weather}-${position}`, false, {
    flight: { mode: "storm" },
  });
  if (state.kind !== "fxq") throw new Error("wrong game");
  const view = state.view;
  view.special!.weather = weather;
  view.planePositionList[plane] = position;
  view.state = 4;
  view.lastDice = dice;
  mutate?.(view);
  const before = flightMovePreview(view, 0, plane);
  const candidate = engine
    .candidates(state, 0)
    .find(
      (item) =>
        item.action.type === "fxq-move" && item.action.plane === plane,
    );
  if (!candidate) throw new Error("missing move");
  const next = engine.apply(state, 0, candidate.action, "storm-move");
  if (next.kind !== "fxq") throw new Error("wrong game");
  const effect = next.view.special?.lastEffect;
  if (!effect) throw new Error("missing effect");
  return { before, effect };
}

function classicAfterMove(position: number, dice: number) {
  const engine = new GameEngine();
  const state = engine.create(
    "fxq",
    2,
    `classic-${position}-${dice}`,
    false,
    {},
  );
  if (state.kind !== "fxq") throw new Error("wrong game");
  const view = state.view;
  view.planePositionList[0] = position;
  view.planePositionList[4] = 0;
  view.state = 4;
  view.lastDice = dice;
  view.sixTimes = 0;
  const candidate = engine
    .candidates(state, 0)
    .find((item) => item.action.type === "fxq-move" && item.action.plane === 0);
  if (!candidate) throw new Error("missing move");
  const next = engine.apply(state, 0, candidate.action, "classic-move");
  if (next.kind !== "fxq") throw new Error("wrong game");
  return next.view;
}

it("summarizes every landing outcome into one ordered token list", () => {
  expect(
    flightLandingSummary(
      preview({ from: 19, base: 4, to: 27, jumped: true }),
    ),
  ).toBe("跳 +4");
  expect(
    flightLandingSummary(
      preview({ from: 11, base: 4, to: 31, jumped: true }),
    ),
  ).toBe("连跳 +16");
  expect(
    flightLandingSummary(
      preview({
        from: 10,
        base: 4,
        baseTo: 14,
        to: 17,
        weather: "tailwind",
        weatherMove: 1,
        boost: 2,
        checkpoint: true,
        energyGain: 2,
      }),
    ),
  ).toBe("顺风 +1，加速 +2，补给 +1，能量 +1");
  expect(
    flightLandingSummary(
      preview({
        from: 10,
        to: 9,
        weather: "crosswind",
        weatherMove: -1,
        energyGain: 1,
      }),
    ),
  ).toBe("侧风 -1，能量 +1");
  expect(
    flightLandingSummary(
      preview({
        from: 10,
        to: 10,
        weather: "crosswind",
        weatherMove: 0,
        shielded: true,
      }),
    ),
  ).toBe("护盾抵消");
  expect(
    flightLandingSummary(
      preview({ from: 54, base: 4, to: 56, bounced: true }),
    ),
  ).toBe("反弹");
  expect(
    flightLandingSummary(preview({ from: 10, to: 0, returned: true })),
  ).toBe("返航");
  expect(
    flightLandingSummary(preview({ from: 55, base: 2, to: 58, finish: true })),
  ).toBe("到达");
  expect(
    flightLandingSummary(
      preview({
        from: 50,
        base: 2,
        to: 58,
        jumped: true,
        finish: true,
      }),
    ),
  ).toBe("到达，连跳 +6");
});

it("formats compact mobile forecast chips with destination and effects", () => {
  expect(
    flightMobileForecastText(
      preview({ plane: 4, from: 19, base: 4, to: 27, jumped: true }),
    ),
  ).toBe("1 号 落点 27，跳 +4");
  expect(
    flightMobileForecastText(
      preview({ plane: 5, from: 10, to: 0, returned: true }),
    ),
  ).toBe("2 号 返航");
  expect(
    flightMobileForecastText(
      preview({ plane: 6, from: 55, base: 2, to: 58, finish: true }),
    ),
  ).toBe("3 号 到达");
  expect(
    flightMobileForecastText(
      preview({
        plane: 7,
        from: 10,
        base: 4,
        baseTo: 14,
        to: 17,
        weather: "tailwind",
        weatherMove: 1,
        boost: 2,
        checkpoint: true,
        energyGain: 2,
      }),
    ),
  ).toBe("4 号 落点 17，顺风 +1，加速 +2，补给 +1，能量 +1");
});

it("plans distinct 3D hint slots, directions and energy motes", () => {
  expect(FLIGHT_HINT_SLOTS.weather.z).toBeLessThan(0);
  expect(FLIGHT_HINT_SLOTS.boost.z).toBeGreaterThan(0);
  expect(FLIGHT_HINT_SLOTS.energy.x).toBeLessThan(0);
  expect(FLIGHT_HINT_SLOTS.energy.z).toBeLessThan(0);
  expect(
    Math.hypot(
      FLIGHT_HINT_SLOTS.weather.x - FLIGHT_HINT_SLOTS.boost.x,
      FLIGHT_HINT_SLOTS.weather.z - FLIGHT_HINT_SLOTS.boost.z,
    ),
  ).toBeGreaterThan(0.9);

  const tailwind = flightPreviewHintPlan(
    preview({ weather: "tailwind", weatherMove: 1 }),
  );
  expect(tailwind.weather).toMatchObject({ weather: "tailwind", arrows: 1 });
  expect(tailwind.weather!.yaw).toBeCloseTo(Math.PI);
  const headwind = flightPreviewHintPlan(
    preview({ weather: "headwind", weatherMove: -1 }),
  );
  expect(headwind.weather).toMatchObject({ weather: "headwind", arrows: 1 });
  expect(headwind.weather!.yaw).toBeCloseTo(0);
  const crosswind = flightPreviewHintPlan(
    preview({ weather: "crosswind", weatherMove: -1, energyGain: 1 }),
  );
  expect(crosswind.weather).toMatchObject({ weather: "crosswind", arrows: 1 });
  expect(crosswind.weather!.yaw).toBeCloseTo(-Math.PI / 2);
  expect(crosswind.energyMotes).toBe(1);
  const storm = flightPreviewHintPlan(
    preview({ weather: "storm", weatherMove: -2 }),
  );
  expect(storm.weather).toMatchObject({ weather: "storm", arrows: 2 });
  expect(storm.weather!.yaw).toBeCloseTo(0);

  expect(flightWeatherHintYaw("tailwind", 0, 1)).toBeCloseTo(0);
  expect(flightWeatherHintYaw("headwind", 0, 1)).toBeCloseTo(Math.PI);

  expect(
    flightPreviewHintPlan(preview({ weatherMove: -2 })).weather,
  ).toMatchObject({ weather: "storm", arrows: 2 });
  expect(
    flightPreviewHintPlan(preview({ weatherMove: 1 })).weather,
  ).toMatchObject({ weather: "tailwind", arrows: 1 });

  expect(
    flightPreviewHintPlan(
      preview({ checkpoint: true, energyGain: 1 }),
    ).energyMotes,
  ).toBe(0);
  expect(
    flightPreviewHintPlan(
      preview({ checkpoint: true, energyGain: 2 }),
    ).energyMotes,
  ).toBe(1);
  const stacked = flightPreviewHintPlan(
    preview({
      weather: "crosswind",
      weatherMove: 0,
      shielded: true,
      boost: 2,
      from: 11,
      base: 4,
      to: 31,
      jumped: true,
    }),
  );
  expect(stacked).toMatchObject({
    weather: null,
    boost: true,
    shield: true,
    jumped: true,
    chained: true,
  });
});

it("derives the same result tokens from a storm lastEffect as from its preview", () => {
  const tailwind = stormAfterMove("tailwind", 1, 10, 4, (view) => {
    view.special!.boost[0] = 1;
  });
  expect(tailwind.before).not.toBeNull();
  expect(tailwind.effect).toMatchObject({
    plane: 1,
    from: 10,
    to: 17,
    weatherMove: 1,
    boost: 2,
  });
  const fromEffect = flightPreviewFromEffect(tailwind.effect);
  expect(flightPreviewTokens(fromEffect)).toEqual(
    flightPreviewTokens(tailwind.before!),
  );
  expect(flightLandingSummary(fromEffect)).toBe("顺风 +1，加速 +2");
  expect(flightStormReceipt(tailwind.effect, "甲")).toBe(
    "上一手：甲 2 号机 10 → 17 格，顺风 +1，加速 +2",
  );

  const shielded = stormAfterMove("headwind", 0, 10, 4, (view) => {
    view.special!.shield[0] = 1;
  });
  expect(shielded.before).toMatchObject({
    shielded: true,
    weatherMove: 0,
  });
  expect(flightLandingSummary(shielded.before!)).toBe("护盾抵消");
  expect(flightPreviewTokens(flightPreviewFromEffect(shielded.effect))).toEqual(
    flightPreviewTokens(shielded.before!),
  );
});

it("reads classic lastAirline moves for the previous-move receipt", () => {
  const plain = classicAfterMove(10, 4);
  expect(plain.lastAirline[0]).toBe(0);
  expect(plain.lastDice).toBe(0);
  expect(flightClassicLastMove(plain)).toMatchObject({
    plane: 0,
    from: 10,
    to: 14,
    jumpExtra: 0,
    bounced: false,
  });
  expect(flightClassicReceipt(plain, "甲")).toBe(
    "上一手：甲 1 号机 10 → 14 格",
  );

  const jumped = classicAfterMove(19, 4);
  expect(flightClassicLastMove(jumped)).toMatchObject({
    plane: 0,
    from: 19,
    to: 27,
    jumpExtra: 4,
    chained: false,
  });
  expect(flightClassicReceipt(jumped)).toBe(
    "上一手：1 号机 19 → 27 格，跳 +4",
  );

  const bounced = classicAfterMove(54, 4);
  expect(flightClassicLastMove(bounced)).toMatchObject({
    plane: 0,
    from: 54,
    to: 56,
    bounced: true,
    jumpExtra: 0,
  });
  expect(flightClassicReceipt(bounced)).toBe(
    "上一手：1 号机 54 → 56 格，反弹",
  );

  const rolledView: FlightView = {
    ...plain,
    lastAirline: [],
    lastDice: 3,
    state: 4,
  };
  expect(flightClassicLastMove(rolledView)).toBeNull();

  const returnedView: FlightView = {
    ...plain,
    planePositionList: plain.planePositionList.map((position, index) =>
      index === 0 ? 0 : position,
    ),
    lastAirline: [0, 12],
    lastDice: 0,
    state: 0,
  };
  expect(flightClassicLastMove(returnedView)).toMatchObject({
    returned: true,
    tokens: ["返航"],
  });
  expect(flightClassicReceipt(returnedView, "甲")).toBe(
    "上一手：甲 1 号机 12 → 0 格，返航",
  );
});

function classicPanelHtml(mobile: boolean) {
  device.mobile = mobile;
  const room = new Room(
    "flight-hints-panel",
    {
      kind: "fxq",
      humans: 2,
      ai: [],
      team: false,
      training: false,
      aiDelayMs: 0,
      flight: { mode: "classic" },
    },
    "flight-hints-panel",
  );
  const tokens = [room.claim("甲"), room.claim("乙")];
  room.seats.forEach((seat) => (seat.ready = true));
  room.start(tokens[0]);
  if (room.state?.kind !== "fxq") throw new Error("wrong game");
  room.state.view.planePositionList[0] = 10;
  room.state.view.state = 4;
  room.state.view.lastDice = 4;
  room.state.view.sixTimes = 0;
  room.version++;
  const snapshot = room.snapshot(tokens[0]);
  if (!snapshot.state || snapshot.state.kind !== "fxq")
    throw new Error("wrong snapshot");
  return renderToString(
    React.createElement(FlightSpecialPanel, {
      view: snapshot.state.view,
      snapshot,
      act: () => {},
      replay: false,
      playersCollapsed: false,
      onTogglePlayers: () => {},
    }),
  );
}

it("shows compact landing predictions and receipts on mobile without the desktop forecast hook", () => {
  const desktop = classicPanelHtml(false);
  expect(desktop).toContain('data-guide-target="fxq.forecast"');
  expect(desktop).not.toContain("flight-mobile-forecast");

  const mobile = classicPanelHtml(true);
  expect(mobile).toContain("flight-mobile-forecast");
  expect(mobile).toContain("flight-mobile-forecast-chip");
  expect(mobile).toContain("本回合");
  expect(mobile).toContain("1 号 落点 14");
  expect(mobile).not.toContain('data-guide-target="fxq.forecast"');
});

it("renders a readable classic previous-move receipt in the panel", () => {
  device.mobile = false;
  const room = new Room(
    "flight-hints-receipt",
    {
      kind: "fxq",
      humans: 2,
      ai: [],
      team: false,
      training: false,
      aiDelayMs: 0,
      flight: { mode: "classic" },
    },
    "flight-hints-receipt",
  );
  const tokens = [room.claim("甲"), room.claim("乙")];
  room.seats.forEach((seat) => (seat.ready = true));
  room.start(tokens[0]);
  if (room.state?.kind !== "fxq") throw new Error("wrong game");
  room.state.view.planePositionList[0] = 14;
  room.state.view.lastAirline = [0, 10, 11, 12, 13];
  room.state.view.state = 0;
  room.state.view.lastDice = 0;
  room.version++;
  const snapshot = room.snapshot(tokens[0]);
  if (!snapshot.state || snapshot.state.kind !== "fxq")
    throw new Error("wrong snapshot");
  const html = renderToString(
    React.createElement(FlightSpecialPanel, {
      view: snapshot.state.view,
      snapshot,
      act: () => {},
      replay: false,
      playersCollapsed: false,
      onTogglePlayers: () => {},
    }),
  );
  expect(html).toContain("flight-receipt");
  expect(html).toContain("上一手：甲 1 号机 10 → 14 格");
});
