// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { usePoisonAnnotations } from "../src/client/poison/usePoisonAnnotations";
import type { PoisonView } from "../src/domain/types";

function makeView(pots: number[][]): PoisonView {
  return {
    rule: 0,
    state: 0,
    lastOp: { playerId: 0, eatCardList: [] },
    pots,
    potValues: [0, 0, 0],
    players: [[], [], []],
    eats: [[], [], []],
    scores: [0, 0, 0],
    finish: 0,
  };
}

function PoisonHarness({
  view,
  version,
}: {
  view: PoisonView;
  version: number;
}) {
  const surface = React.useRef<HTMLDivElement>(null);
  usePoisonAnnotations(surface, true, view, "room", "play", version);
  return (
    <div ref={surface} className="original-game" data-game="dy">
      <div className="poison-pots">
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            data-guide-target="dy.pot"
            data-guide-id={index}
          >
            <div className="relative" />
          </div>
        ))}
      </div>
      <div
        className="dy-card dy-card-1 border"
        data-guide-target="dy.card"
        data-guide-id="0"
      />
      <div
        className="dy-card dy-card-0 border"
        data-guide-target="dy.card"
        data-guide-id="42"
      />
      <div
        className="dy-card dy-card-2 border"
        data-guide-target="dy.card"
        data-guide-id="7"
      />
    </div>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("annotates pots, danger thresholds and special cards in place", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
    true;
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    await act(async () => {
      root.render(
        <PoisonHarness
          view={makeView([[42, 43], [12, 7, 2, 1], [0]])}
          version={1}
        />,
      );
    });
    const pots = Array.from(
      container.querySelectorAll<HTMLElement>(
        '.poison-pots > [data-guide-target="dy.pot"]',
      ),
    );
    expect(pots).toHaveLength(3);
    expect(pots[0].dataset.dyPot).toBe("red");
    expect(pots[0].dataset.dyTotal).toBe("8");
    expect(pots[0].dataset.dyCap).toBe("13");
    expect(pots[0].dataset.dyStatus).toBe("safe");
    expect(pots[0].dataset.dyPotLabel).toBe("红锅 · 8/13 · 安全");
    expect(pots[0].dataset.dySpecialCount).toBe("2");
    expect(pots[0].getAttribute("role")).toBe("group");
    expect(pots[0].getAttribute("aria-label")).toContain("总值 8，上限 13");
    expect(pots[1].dataset.dyPot).toBe("blue");
    expect(pots[1].dataset.dyTotal).toBe("13");
    expect(pots[1].dataset.dyStatus).toBe("danger");
    expect(pots[1].dataset.dyPotLabel).toBe("蓝锅 · 13/13 · 危险");
    expect(pots[2].dataset.dyPot).toBe("purple");
    expect(pots[2].dataset.dyTotal).toBe("1");
    expect(pots[2].dataset.dyStatus).toBe("safe");

    const cards = Array.from(
      container.querySelectorAll<HTMLElement>(".dy-card[data-guide-id]"),
    );
    const normal = cards.find(
      (card) => card.getAttribute("data-guide-id") === "0",
    )!;
    const special = cards.find(
      (card) => card.getAttribute("data-guide-id") === "42",
    )!;
    const other = cards.find(
      (card) => card.getAttribute("data-guide-id") === "7",
    )!;
    expect(normal.hasAttribute("data-dy-special")).toBe(false);
    expect(normal.getAttribute("aria-label")).toBeNull();
    expect(special.getAttribute("data-dy-special")).toBe("true");
    expect(special.getAttribute("data-dy-color")).toBe("0");
    expect(special.getAttribute("data-dy-value")).toBe("4");
    expect(special.getAttribute("aria-label")).toBe("剧毒牌 4");
    expect(other.hasAttribute("data-dy-special")).toBe(false);
    expect(other.getAttribute("data-dy-color")).toBe("1");
    expect(other.getAttribute("data-dy-value")).toBe("4");

    await act(async () => {
      root.render(
        <PoisonHarness
          view={makeView([[0], [12, 12], []])}
          version={2}
        />,
      );
    });
    const updated = container.querySelectorAll<HTMLElement>(
      '.poison-pots > [data-guide-target="dy.pot"]',
    );
    expect(updated[1].dataset.dyTotal).toBe("14");
    expect(updated[1].dataset.dyStatus).toBe("danger");
    expect(updated[1].dataset.dyPotLabel).toBe("蓝锅 · 14/13 · 已爆锅");
    expect(updated[2].dataset.dyStatus).toBe("empty");
    expect(updated[2].dataset.dyPotLabel).toBe("紫锅 · 0/13 · 空锅");
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});
