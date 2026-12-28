// @vitest-environment jsdom
import "fake-indexeddb/auto";
import React from "react";
import { act, create } from "react-test-renderer";
import { expect, it, vi } from "vitest";
import { useAppProgress } from "../src/client/app-progress";
import { ClientStore } from "../src/client/storage";

it("records the first launch silently and announces later completions", async () => {
  const store = new ClientStore();
  const onUnlocked = vi.fn();
  let progress!: ReturnType<typeof useAppProgress>;
  function Harness() {
    progress = useAppProgress({
      store,
      snapshot: null,
      network: false,
      onUnlocked,
    });
    return null;
  }
  let view!: ReturnType<typeof create>;
  act(() => {
    view = create(<Harness />);
  });
  try {
    await vi.waitFor(async () => {
      const saved = await store.achievements();
      expect(
        saved.some((item) => item.achievementId === "app.first-launch"),
      ).toBe(true);
    });
    expect(onUnlocked).not.toHaveBeenCalled();
    await act(async () => {
      await progress.recordCompletion([
        { playId: "room:first", kind: "tq", win: true },
      ]);
    });
    expect(onUnlocked).toHaveBeenCalled();
    const announced = onUnlocked.mock.calls.flatMap((call) =>
      (call[0] as { achievementId: string }[]).map(
        (item) => item.achievementId,
      ),
    );
    expect(announced).toEqual(
      expect.arrayContaining([
        "app.first-completion",
        "app.first-win",
        "tq.first-clear",
        "tq.first-win",
      ]),
    );
    expect(announced).not.toContain("app.first-launch");
  } finally {
    act(() => view.unmount());
  }
});
