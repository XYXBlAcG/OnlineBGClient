import { expect, it, vi } from "vitest";
import { TableAnimator } from "../src/client/motion/table-animator";
import { sampleTable } from "../src/client/motion/table-sample";

it("refreshes artwork and bounds together after layout settles without losing source opacity", () => {
  let frame: FrameRequestCallback | undefined;
  let bounds = { x: 20, y: 20, width: 20, height: 20 } as DOMRect;
  class Tile {
    style = { opacity: "0.65" } as CSSStyleDeclaration;
    offsetWidth = 20;
    getBoundingClientRect() {
      return bounds;
    }
    closest(selector: string) {
      return selector.includes(".uno-list") ? this : null;
    }
    getAttribute(name: string) {
      return name === "data-motion-key" ? "tile" : null;
    }
    removeAttribute() {}
    querySelectorAll() {
      return [];
    }
    cloneNode() {
      return new Tile();
    }
  }
  vi.stubGlobal("SVGGraphicsElement", class {});
  vi.stubGlobal("SVGElement", class {});
  vi.stubGlobal("HTMLElement", Tile);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frame = callback;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  try {
    const tile = new Tile();
    const surface = { querySelectorAll: () => [tile] } as unknown as Element;
    const current = sampleTable(surface);
    const settled = { x: 40, y: 40, width: 40, height: 40 } as DOMRect;
    const previous = [{ ...current[0], bounds: settled }];
    const animator = new TableAnimator(surface, previous, current, 1);
    animator.play([], []);
    expect(tile.style.opacity).toBe("0");
    bounds = settled;
    frame!(0);
    expect(current[0].bounds).toBe(settled);
    expect((current[0].copy as HTMLElement).style.transform).toBe("scale(2)");
    expect(tile.style.opacity).toBe("0.65");
    animator.cancel();
    expect(tile.style.opacity).toBe("0.65");
  } finally {
    vi.unstubAllGlobals();
  }
});

it.each([true, false])("only moves surviving UNO hand cards when the hand changes (%s)", (handChanged) => {
  const animate = vi.fn(() => ({
    finished: Promise.resolve(),
    cancel() {},
  }));
  class UnoCard {
    classList = { contains: (name: string) => name === "uno-print" };
    offsetWidth = 50;
    style = { opacity: "" };
    animate = animate;
  }
  vi.stubGlobal("HTMLElement", UnoCard);
  vi.stubGlobal("requestAnimationFrame", vi.fn());
  try {
    const node = new UnoCard();
    const sample = {
      node: node as unknown as Element,
      bounds: { x: 80, y: 0, width: 100, height: 150 } as DOMRect,
      copy: node as unknown as Element,
      key: "uno-card-5",
      hand: true,
      small: null,
      zone: null,
    };
    const previous = [{ ...sample, bounds: { ...sample.bounds, x: 40 } }];
    if (handChanged) previous.push({ ...sample, key: "uno-card-9" });
    const animator = new TableAnimator({} as Element, previous, [sample], 1);
    animator.play([], []);

    expect(node.style.opacity).toBe("");
    if (handChanged)
      expect(animate).toHaveBeenCalledWith(
        [{ transform: "translate(-20px,0px)" }, { transform: "none" }],
        expect.objectContaining({ duration: 240 }),
      );
    else expect(animate).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
