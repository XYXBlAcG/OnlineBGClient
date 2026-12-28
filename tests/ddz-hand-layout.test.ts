// @vitest-environment jsdom
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { afterEach, expect, it, vi } from "vitest";
import { ddzCardRank } from "../src/client/ddz/hand-layout";
import { OriginalGame } from "../src/client/OriginalGame";
import { Room } from "../src/domain/room";

it("maps one-based card ids to upstream ddz ranks", () => {
  expect(ddzCardRank(1)).toBe(14);
  expect(ddzCardRank(2)).toBe(15);
  expect(ddzCardRank(3)).toBe(3);
  expect(ddzCardRank(40)).toBe(14);
  expect(ddzCardRank(53)).toBe(54);
  expect(ddzCardRank(54)).toBe(53);
  expect(ddzCardRank(0)).toBe(0);
});

afterEach(() => { vi.unstubAllGlobals(); });

// Exercise the actual hand renderer. The two jokers occupy one rank slot.
it.each([
  [1, 14, 27, 40, 3, 5, 6, 8, 11, 13, 2, 53, 54],
  [1, 14, 27, 40, 5, 18, 31, 6, 19, 32, 10, 11, 12, 13, 2, 53, 54, 3, 4, 7],
  [53, 54, 10],
  [3],
].map(ids => ({ ids })))("keeps native columns and vertical stacks for $ids", ({ ids }) => {
  const room = new Room("native", {
    kind: "ddz", humans: 3, ai: [], team: false, training: false,
  });
  const tokens = ["甲", "乙", "丙"].map(name => room.claim(name));
  tokens.forEach(token => room.setReady(token, true));
  room.start(tokens[0]);
  room.act(tokens[0], "claim", room.version, { type: "ddz-claim" });
  const snapshot = room.snapshot(tokens[0]);
  if (snapshot.state?.kind !== "ddz") throw new Error("missing hand");
  snapshot.state.view.playerCardLists[1] = ids;
  snapshot.state.view.playerRestCardCounts[1] = ids.length;
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  const root = document.createElement("div");
  const renderer = createRoot(root);
  flushSync(() => renderer.render(createElement(OriginalGame, {
    snapshot, act: () => {}, end: () => {}, onReplay: () => {},
  })));
  const cards = root.querySelectorAll<HTMLElement>(".ddz-my-poker");
  renderer.unmount();
  expect(cards.length).toBe(ids.length);
  const tops = new Map<number, number>();
  for (const card of cards) {
    const id = Number(card.className.match(/ddz-poker-(\d+)/)?.[1]);
    const rank = Math.min(16, ddzCardRank(id));
    const left = parseFloat(card.style.left);
    expect(left).toBeCloseTo((16 - rank) * 48 * 70 / 159, 2);
    expect(left + 116 * 70 / 159).toBeLessThanOrEqual(326);
    const top = parseFloat(card.style.top);
    if (tops.has(rank)) expect(tops.get(rank)! - top).toBeCloseTo(58 * 70 / 159, 2);
    tops.set(rank, top);
  }
});
