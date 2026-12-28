import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { guideTarget } from "../src/client/guide-targets";
import { guideFor } from "../src/client/beginner-guides";
import { GameEngine } from "../src/domain/engine";

describe("3D guide target compatibility", () => {
  it("matches both 2.5D SVG and 3D DOM flight markers", () => {
    expect(guideTarget("fxq.landing").selector).toBe(
      '[data-guide-target="fxq.landing"], .flight-landing-marker circle',
    );
    expect(guideTarget("fxq.finish").selector).toBe(
      '[data-guide-target="fxq.finish"], .flight-finish-marker circle',
    );
    expect(guideTarget("fxq.checkpoint").selector).toBe(
      '[data-guide-target="fxq.checkpoint"], .flight-checkpoint-marker circle',
    );
  });

  it("resolves every checkers guide key through data-guide-target anchors", () => {
    const engine = new GameEngine();
    const state = engine.create("tq", 2, "checkers-guide-3d");
    const actor = engine.actors(state)[0];
    const snapshot = {
      state: engine.project(state, actor),
      actor,
      candidates: engine.candidates(state, actor),
      finished: false,
      version: 1,
    };
    for (const key of [
      "tq.camp",
      "tq.piece",
      "tq.landing",
      "tq.route",
      "tq.special",
    ] as const) {
      const query = guideTarget(key, snapshot);
      expect(query.selector).toBeUndefined();
      expect(query.key).toBe(key === "tq.camp" ? "tq.cell" : key);
    }
    expect(guideTarget("tq.camp", snapshot).ids).toHaveLength(10);
    expect(guideTarget("tq.piece", snapshot).ids!.length).toBeGreaterThan(0);
    expect(guideTarget("tq.route", snapshot).wait).toContain("先点击");
  });

  it("keeps the 3D checkers table and special panel anchors in sync", () => {
    const table = readFileSync(
      resolve("src/client/checkers/CheckersTable3D.tsx"),
      "utf8",
    );
    const special = readFileSync(
      resolve("src/client/checkers/CheckersSpecialPanel.tsx"),
      "utf8",
    );
    for (const key of ["tq.cell", "tq.piece", "tq.landing", "tq.route"]) {
      expect(table).toContain(`data-guide-target="${key}"`);
    }
    expect(special).toContain('data-guide-target="tq.special"');
    expect(table).toContain("checkersRouteLandingLabel");
    expect(table).toContain("checkersRouteOptionLabel");
  });
});

describe("checkers jump guide accuracy", () => {
  it("teaches direct final-landing clicks instead of multi-click jumps", () => {
    const classic = guideFor("tq", { checkers: { mode: "classic" } })!;
    const siege = guideFor("tq", { checkers: { mode: "siege" } })!;
    const classicJump = classic.steps.find(
      (step) => step.focus.target === "tq.route",
    )!;
    const classicCopy = [
      classicJump.text,
      classicJump.tip,
      classicJump.focus.caption,
      ...classicJump.details,
    ].join("\n");
    expect(classicCopy).toContain("最终落点");
    expect(classicCopy).toContain("中间落点");
    expect(classicCopy).toContain("连续跳跃");
    expect(classicCopy).not.toContain("点第一跳");
    expect(classicCopy).not.toContain("再点下一跳");
    expect(classicCopy).not.toContain("确认之后才计作");

    const siegeReward = siege.steps.find((step) =>
      step.title.includes("连跳"),
    )!;
    expect(siegeReward.text).toContain("连续跳跃 2 步或更多");
    expect(siegeReward.details.join("\n")).toContain("最终落点");
    expect(siegeReward.details.join("\n")).toContain("中间落点");
    expect(siegeReward.details.length).toBeGreaterThanOrEqual(3);
  });
});
