// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { useDdzEnhancements } from "../src/client/ddz/useDdzEnhancements";

const handIds = [40, 27, 1, 39, 51, 12, 50, 24, 11, 36, 23, 34, 8, 44, 5, 17, 3];
const originalLefts = [42.2642, 63.3962, 84.5283, 105.66, 126.792, 169.057, 232.453, 253.585, 274.717];
const tops = [51.0692, 25.5346, 0];

function cardLefts(ids: number[]) {
  const counts = [3, 1, 2, 2, 2, 2, 2, 2, 1];
  let group = 0;
  let used = 0;
  return ids.map((_, index) => {
    while (used >= counts[group]) {
      group += 1;
      used = 0;
    }
    const top = tops[used] ?? 0;
    used += 1;
    return { left: originalLefts[group], top, zIndex: 100 + index, index };
  });
}

function DdzHarness({
  active,
  role,
  remaining,
  version,
}: {
  active: boolean;
  role: string | null;
  remaining: number;
  version: number;
}) {
  const surface = React.useRef<HTMLDivElement>(null);
  useDdzEnhancements(
    surface,
    active,
    { playerRestCardCounts: [0, 17, 17, 17], isFinish: false },
    0,
    role,
    remaining,
    "room",
    "play",
    version,
  );
  const positions = React.useMemo(() => cardLefts(handIds), []);
  return (
    <div ref={surface} className="original-game" data-game="ddz">
      <div
        className="table-hand-region"
        ref={(element) => {
          if (element)
            Object.defineProperty(element, "clientWidth", {
              configurable: true,
              get: () => 1173,
            });
        }}
        style={{ paddingLeft: "28px", paddingRight: "28px" }}
      >
        <div className="mx-4 flex justify-center space-x-8 h-10" />
        <div
          className="ddz-poker-list mt-8 mx-auto"
          style={
            {
              height: "121.069px",
              width: "326px",
              maxWidth: "100%",
              zoom: "1.4",
            } as React.CSSProperties
          }
        >
          {handIds.map((id, index) => {
            const position = positions[index];
            return (
              <div
                key={id}
                className={`ddz-poker ddz-poker-${id} ddz-my-poker`}
                style={{
                  left: `${position.left}px`,
                  top: `${position.top}px`,
                  zIndex: position.zIndex,
                  filter: "brightness(1)",
                  transform: "scale(0.440252)",
                  touchAction: "pinch-zoom",
                }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("preserves the native rank columns, gaps and stacks and docks the self badge", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
    true;
  const rect = vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockReturnValue({
      width: 71.5,
      height: 98,
      top: 0,
      left: 0,
      right: 71.5,
      bottom: 98,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
  let frame = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frame += 1;
    callback(0);
    return frame;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    await act(async () => {
      root.render(
        <DdzHarness
          active
          role="landlord"
          remaining={17}
          version={1}
        />,
      );
    });
    const surface = container.querySelector<HTMLElement>(".original-game")!;
    expect(surface.getAttribute("data-ddz-enhanced")).toBe("true");
    const badge = surface.querySelector<HTMLElement>(".ddz-self-badge")!;
    expect(badge).not.toBeNull();
    expect(badge.getAttribute("data-ddz-self-badge")).toBe("landlord");
    expect(badge.textContent).toContain("你 · 地主");
    expect(badge.textContent).toContain("余 17 张");
    const hand = surface.querySelector<HTMLElement>(".table-hand-region")!;
    expect(hand.firstElementChild).toBe(badge);
    const list = surface.querySelector<HTMLElement>(".ddz-poker-list")!;
    const width = parseFloat(list.style.width);
    expect(width).toBe(326);
    expect(width).toBeLessThanOrEqual(796);
    const cards = Array.from(
      list.querySelectorAll<HTMLElement>(".ddz-my-poker"),
    );
    expect(cards).toHaveLength(17);
    const lefts = cards.map((card) => parseFloat(card.style.left));
    expect(lefts[0]).toBe(originalLefts[0]);
    expect(lefts[1]).toBe(originalLefts[0]);
    expect(lefts[2]).toBe(originalLefts[0]);
    expect(new Set(lefts.map((left) => left.toFixed(2))).size).toBe(9);
    expect(lefts[3]).toBe(originalLefts[1]);
    expect(lefts[4]).toBeGreaterThan(lefts[3]);
    expect(lefts[5]).toBeCloseTo(lefts[4], 2);
    expect(lefts[6]).toBeGreaterThan(lefts[4]);
    expect(lefts.at(-1)! + 51.07).toBeLessThanOrEqual(width + 0.05);
    expect(cards[0].style.top).toBe("51.0692px");
    expect(cards[2].style.top).toBe("0px");
    expect(cards[2].style.transform).toBe("scale(0.440252)");
    expect(cards[0].style.filter).toBe("brightness(1)");

    await act(async () => {
      root.render(
        <DdzHarness active role="farmer" remaining={5} version={2} />,
      );
    });
    const updated = container.querySelector<HTMLElement>(".ddz-self-badge")!;
    expect(updated.getAttribute("data-ddz-self-badge")).toBe("farmer");
    expect(updated.textContent).toContain("你 · 农民");
    expect(updated.textContent).toContain("余 5 张");
    expect(updated.getAttribute("data-ddz-remaining")).toBe("5");
    expect(
      parseFloat(
        container.querySelector<HTMLElement>(".ddz-poker-list")!.style.width,
      ),
    ).toBeCloseTo(width, 1);

    await act(async () => {
      root.render(
        <DdzHarness active={false} role="farmer" remaining={5} version={3} />,
      );
    });
    expect(
      container.querySelector<HTMLElement>(".original-game")!.hasAttribute(
        "data-ddz-enhanced",
      ),
    ).toBe(false);
    expect(container.querySelector(".ddz-self-badge")).toBeNull();
  } finally {
    await act(async () => root.unmount());
    container.remove();
    rect.mockRestore();
  }
});

it("keeps an enlarged hand inside a smaller viewport", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
    true;
  const rect = vi
    .spyOn(HTMLElement.prototype, "getBoundingClientRect")
    .mockImplementation(function (this: HTMLElement) {
      const width = this.classList?.contains("original-game")
        ? 1000
        : this.classList?.contains("table-hand-region")
          ? 1600
          : 71.5;
      return {
        width,
        height: 98,
        top: 0,
        left: 0,
        right: width,
        bottom: 98,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      } as DOMRect;
    });
  let frame = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frame += 1;
    callback(0);
    return frame;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  try {
    await act(async () => {
      root.render(
        <DdzHarness
          active
          role="landlord"
          remaining={17}
          version={1}
        />,
      );
    });
    const list = container.querySelector<HTMLElement>(".ddz-poker-list")!;
    const width = parseFloat(list.style.width);
    expect(width).toBe(326);
    expect(width).toBeLessThan(510);
    const cards = Array.from(
      list.querySelectorAll<HTMLElement>(".ddz-my-poker"),
    );
    const lastLeft = parseFloat(cards.at(-1)!.style.left);
    expect(lastLeft + 51.07).toBeLessThanOrEqual(width + 0.05);
  } finally {
    await act(async () => root.unmount());
    container.remove();
    rect.mockRestore();
  }
});
