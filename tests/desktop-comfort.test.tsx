// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi, beforeEach, afterEach } from "vitest";
import { bindHandFeedback } from "../src/client/ddz/hand-feedback";
import { GameLibrary } from "../src/client/lobby/GameLibrary";
import { Stepper } from "../src/client/ui/Controls";

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it("keeps the original hand in charge of legality and clears only picked cards", async () => {
  const hand = document.createElement("div");
  hand.innerHTML =
    '<div class="mx-4"><button>出牌</button></div><div class="ddz-my-poker" id="3"></div><div class="ddz-my-poker" id="16"></div><div class="ddz-my-poker" id="23"></div>';
  document.body.append(hand);
  const cards = Array.from(hand.querySelectorAll<HTMLElement>(".ddz-my-poker"));
  const reset = vi.fn();
  cards.forEach((c) => c.addEventListener("click", reset));
  const stop = bindHandFeedback(hand);
  try {
    cards[0].style.filter = cards[1].style.filter = "brightness(0.8)";
    await Promise.resolve();
    const status = hand.querySelector("[role=status]")!;
    expect(status.textContent).toContain("对子");
    expect(status.textContent).toContain("出后剩 1 张");
    hand.querySelector("button")!.disabled = true;
    await Promise.resolve();
    expect(status.textContent).toContain("暂不能出");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(reset).toHaveBeenCalledTimes(2);
  } finally {
    stop();
    hand.remove();
  }
  expect(hand.querySelector(".ddz-hand-feedback")).toBeNull();
});

it("supports search shortcuts without submitting during IME composition", () => {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  const onSelect = vi.fn();
  try {
    act(() =>
      root.render(
        <GameLibrary
          selected="uno"
          favorites={[]}
          recent={[]}
          onSelect={onSelect}
          onFavorite={() => {}}
        />,
      ),
    );
    const input = el.querySelector("input")!;
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "/" }));
    expect(document.activeElement).toBe(input);
    act(() => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )!.set!.call(input, "DDZ");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(el.querySelectorAll(".game-card-main")).toHaveLength(1);
    input.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Enter",
        isComposing: true,
        bubbles: true,
      }),
    );
    expect(onSelect).not.toHaveBeenCalled();
    input.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    expect(onSelect).toHaveBeenCalledWith("ddz");
    act(() => el.querySelector<HTMLButtonElement>(".ui-search-clear")!.click());
    expect(input.value).toBe("");
    expect(document.activeElement).toBe(input);
  } finally {
    act(() => root.unmount());
    el.remove();
  }
});

it("changes seat count with arrows without crossing the upper limit", () => {
  const el = document.createElement("div");
  const root = createRoot(el);
  const change = vi.fn();
  try {
    act(() =>
      root.render(
        <Stepper
          label="人数"
          value={4}
          min={1}
          max={4}
          onValueChange={change}
        />,
      ),
    );
    for (const key of ["ArrowUp", "ArrowDown"])
      act(() => {
        el.querySelector("input")!.dispatchEvent(
          new KeyboardEvent("keydown", { key, bubbles: true }),
        );
      });
    expect(change.mock.calls).toEqual([[3]]);
  } finally {
    act(() => root.unmount());
  }
});
