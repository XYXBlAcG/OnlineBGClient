// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { useSplendorFit } from "../src/client/splendor/useSplendorFit";

function SplendorHarness({ active = true }: { active?: boolean }) {
  const surface = React.useRef<HTMLDivElement>(null);
  useSplendorFit(surface, active, "room", "play");
  return (
    <div ref={surface} className="original-game" data-game="ccbs">
      <div
        className="splendor-table"
        ref={(element) => {
          if (!element) return;
          Object.defineProperty(element, "clientWidth", {
            configurable: true,
            get: () => 1233,
          });
          Object.defineProperty(element, "clientHeight", {
            configurable: true,
            get: () => 642,
          });
        }}
      />
    </div>
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("writes the fit scale on desktop and clears it when disabled", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
    true;
  const widthDescriptor = Object.getOwnPropertyDescriptor(
    window,
    "innerWidth",
  );
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    value: 1280,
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
    await act(async () => root.render(<SplendorHarness />));
    const surface = container.querySelector<HTMLElement>(".original-game")!;
    expect(surface.getAttribute("data-ccbs-fit")).toBe("true");
    const scale = parseFloat(
      surface.style.getPropertyValue("--ccbs-fit-scale"),
    );
    expect(scale).toBeGreaterThan(1);
    expect(scale).toBeCloseTo(1.044, 3);

    await act(async () => root.render(<SplendorHarness active={false} />));
    expect(surface.hasAttribute("data-ccbs-fit")).toBe(false);
    expect(surface.style.getPropertyValue("--ccbs-fit-scale")).toBe("");
  } finally {
    await act(async () => root.unmount());
    container.remove();
    if (widthDescriptor)
      Object.defineProperty(window, "innerWidth", widthDescriptor);
  }
});

it("does not override the mobile shell scale", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
    true;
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
        <div className="mobile-shell">
          <SplendorHarness />
        </div>,
      );
    });
    const surface = container.querySelector<HTMLElement>(".original-game")!;
    expect(surface.hasAttribute("data-ccbs-fit")).toBe(false);
  } finally {
    await act(async () => root.unmount());
    container.remove();
  }
});
