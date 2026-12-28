import { describe, expect, it } from "vitest";
import { GameEngine } from "../src/domain/engine";
import {
  checkersLastOpSentence,
  checkersLastOpVisual,
  checkersRouteLandingLabel,
  checkersRouteOptionLabel,
  checkersRouteTargetTitle,
  checkersRouteTypeLabel,
  checkersRouteTypeShort,
  summarizeCheckersRoute,
} from "../src/client/checkers/routeHints";

describe("checkers route hints", () => {
  it("distinguishes a plain move, a single jump and a chained jump", () => {
    const move = summarizeCheckersRoute([6, 61]);
    expect(move).toMatchObject({
      from: 6,
      to: 61,
      steps: 1,
      hops: 0,
      kind: "move",
    });
    expect(checkersRouteTypeLabel(move!)).toBe("移动 1 步");
    expect(checkersRouteLandingLabel(move!)).toBe(
      "移动到 61 号位（移动 1 步）",
    );
    expect(checkersRouteOptionLabel(move!)).toBe(
      "从 6 号位移动到 61 号位，移动 1 步",
    );

    const jump = summarizeCheckersRoute([3, 62]);
    expect(jump).toMatchObject({
      from: 3,
      to: 62,
      steps: 1,
      hops: 1,
      kind: "jump",
    });
    expect(checkersRouteTypeLabel(jump!)).toBe("跳跃 1 步");
    expect(checkersRouteLandingLabel(jump!)).toBe("跳到 62 号位（跳跃 1 步）");
    expect(checkersRouteOptionLabel(jump!)).toBe(
      "从 3 号位跳到 62 号位，跳跃 1 步",
    );

    const chain = summarizeCheckersRoute([0, 3, 60]);
    expect(chain).toMatchObject({
      from: 0,
      to: 60,
      steps: 2,
      hops: 2,
      kind: "chain",
    });
    expect(checkersRouteTargetTitle(chain!)).toBe("跳到 60 号位");
    expect(checkersRouteTypeLabel(chain!)).toBe("连续跳跃 2 步");
    expect(checkersRouteLandingLabel(chain!)).toBe(
      "跳到 60 号位（连续跳跃 2 步）",
    );
    expect(checkersRouteOptionLabel(chain!)).toBe(
      "从 0 号位跳到 60 号位，连续跳跃 2 步",
    );
    expect(summarizeCheckersRoute([])).toBeNull();
    expect(summarizeCheckersRoute([3])).toBeNull();
  });

  it("classifies every real candidate from the checkers rules", () => {
    const engine = new GameEngine();
    let state = engine.create("tq", 2, "route-hints");
    const seen = new Set<string>();
    for (let turn = 0; turn < 80 && !engine.finished(state); turn += 1) {
      const actor = engine.actors(state)[0];
      const candidates = engine
        .candidates(state, actor)
        .filter(
          (candidate): candidate is typeof candidate & {
            action: Extract<typeof candidate.action, { type: "tq-move" }>;
          } => candidate.action.type === "tq-move",
        );
      for (const candidate of candidates) {
        const summary = summarizeCheckersRoute(candidate.action.route);
        expect(summary).not.toBeNull();
        expect(summary!.steps).toBe(candidate.action.route.length - 1);
        expect(summary!.from).toBe(candidate.action.route[0]);
        expect(summary!.to).toBe(candidate.action.route.at(-1));
        if (summary!.kind === "move") expect(summary!.hops).toBe(0);
        if (summary!.kind === "jump") {
          expect(summary!.steps).toBe(1);
          expect(summary!.hops).toBe(1);
        }
        if (summary!.kind === "chain")
          expect(summary!.steps).toBeGreaterThanOrEqual(2);
        seen.add(summary!.kind);
      }
      const move =
        candidates.find((candidate) => candidate.action.route.length >= 3) ??
        candidates[0];
      if (!move) break;
      state = engine.apply(state, actor, move.action, `hint:${turn}`);
    }
    expect([...seen].sort()).toEqual(["chain", "jump", "move"]);
  });

  it("formats last-move receipts with player, endpoints and step type", () => {
    const move = summarizeCheckersRoute([6, 61])!;
    const jump = summarizeCheckersRoute([3, 62])!;
    const chain = summarizeCheckersRoute([0, 3, 60])!;
    expect(checkersLastOpVisual(move, "乙")).toBe("乙 6 → 61");
    expect(checkersRouteTypeShort(move)).toBe("移动 1 步");
    expect(checkersLastOpSentence(move, "乙")).toBe(
      "上一手：乙 从 6 号位移动到 61 号位，移动 1 步",
    );
    expect(checkersLastOpVisual(jump, "甲")).toBe("甲 3 → 62");
    expect(checkersRouteTypeShort(jump)).toBe("跳跃 1 步");
    expect(checkersLastOpSentence(jump, "甲")).toBe(
      "上一手：甲 从 3 号位跳到 62 号位，跳跃 1 步",
    );
    expect(checkersLastOpVisual(chain, "甲")).toBe("甲 0 → 60");
    expect(checkersRouteTypeShort(chain)).toBe("连跳 2 步");
    expect(checkersLastOpSentence(chain, "甲")).toBe(
      "上一手：甲 从 0 号位跳到 60 号位，连续跳跃 2 步",
    );
  });
});
