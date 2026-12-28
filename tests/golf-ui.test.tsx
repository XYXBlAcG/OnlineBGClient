import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GolfTable } from "../src/client/golf/GolfTable";
import { GolfTable3D } from "../src/client/golf/GolfTable3D";
import { golfLeadSummary, golfLiveTotal } from "../src/client/golf/hud";
import {
  GOLF_TAP_SLOP,
  golfDemoEndPoint,
  golfDemoSeen,
  golfPointerIntent,
  golfPullCanShoot,
  golfPullFrom,
  golfPullLabel,
  golfPullPhase,
  golfTapAim,
  markGolfDemoSeen,
  orbitGolfOffset,
} from "../src/client/golf/interaction";
import { GOLF_LOCATOR_CYCLE_SECONDS, golfLocatorPulse } from "../src/client/golf/render3d/locator";
import type { GameSnapshot } from "../src/client/OriginalGame";
import type { GolfPlayer } from "../src/domain/golf/types";
import { Room } from "../src/domain/room";

const ball = { x: 5, y: 4 };
const player = (scores: number[], strokes: number): GolfPlayer => ({
  position: { x: 2, y: 4 },
  strokes,
  scores,
  sunk: false,
  lastShot: null,
});

function golfRoom() {
  const room = new Room("golf-ui", {
    kind: "golf",
    humans: 2,
    ai: [],
    team: false,
    training: false,
  });
  const host = room.claim("阿青");
  const guest = room.claim("小白");
  room.setReady(guest, true);
  room.start(host);
  const snapshot = room.snapshot(host);
  if (snapshot.state?.kind !== "golf") throw new Error("golf state missing");
  return {
    snapshot: snapshot as GameSnapshot,
    view: snapshot.state.view,
  };
}

function tableProps() {
  const { snapshot, view } = golfRoom();
  return {
    view,
    snapshot,
    act: () => {},
    replay: false,
    pending: false,
    animate: false,
    rate: 1,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("golf pointer intent and pull cancellation", () => {
  it("only starts a pull from near the ball in aim mode and orbits elsewhere", () => {
    expect(
      golfPointerIntent({
        cameraMode: "aim",
        canPutt: true,
        cursor: { x: 5.4, y: 4 },
        ball,
      }),
    ).toBe("pull");
    expect(
      golfPointerIntent({
        cameraMode: "aim",
        canPutt: true,
        cursor: { x: 7, y: 4 },
        ball,
      }),
    ).toBe("orbit");
    expect(
      golfPointerIntent({
        cameraMode: "aim",
        canPutt: false,
        cursor: { x: 5.4, y: 4 },
        ball,
      }),
    ).toBe("orbit");
    expect(
      golfPointerIntent({
        cameraMode: "aim",
        canPutt: true,
        cursor: null,
        ball,
      }),
    ).toBe("orbit");
    expect(
      golfPointerIntent({
        cameraMode: "orbit",
        canPutt: true,
        cursor: { x: 5.4, y: 4 },
        ball,
      }),
    ).toBe("ignore");
  });

  it("turns a ground tap into a direction without reacting to drags", () => {
    expect(
      golfTapAim({ cursor: { x: 5, y: 7 }, ball, movedPx: 2, canPutt: true }),
    ).toBeCloseTo(Math.PI / 2);
    expect(
      golfTapAim({
        cursor: { x: 3, y: 4 },
        ball,
        movedPx: GOLF_TAP_SLOP + 1,
        canPutt: true,
      }),
    ).toBeNull();
    expect(
      golfTapAim({ cursor: null, ball, movedPx: 0, canPutt: true }),
    ).toBeNull();
    expect(
      golfTapAim({ cursor: { x: 5, y: 7 }, ball, movedPx: 0, canPutt: false }),
    ).toBeNull();
    expect(
      golfTapAim({
        cursor: { x: 5.05, y: 4 },
        ball,
        movedPx: 0,
        canPutt: true,
      }),
    ).toBeNull();
  });

  it("cancels a pull below the threshold, back at the ball, or after Escape", () => {
    const charging = { power: 0.5, distance: 1, moved: 0.5 };
    expect(golfPullPhase(charging)).toBe("charging");
    expect(golfPullCanShoot(charging)).toBe(true);
    expect(golfPullPhase({ ...charging, moved: 0.05 })).toBe("arming");
    expect(golfPullPhase({ ...charging, distance: 0.2 })).toBe("cancelled");
    expect(golfPullPhase({ ...charging, power: 0.02 })).toBe("cancelled");
    expect(golfPullPhase({ ...charging, latched: true })).toBe("cancelled");
    expect(golfPullCanShoot({ ...charging, latched: true })).toBe(false);
    expect(golfPullLabel("charging", 62)).toBe("力度 62%");
    expect(golfPullLabel("arming", 4)).toBe("拖动蓄力");
    expect(golfPullLabel("cancelled", 62)).toBe("松开取消");
    expect(golfPullLabel("cancelled", 62, true)).toBe("已取消");
  });

  it("keeps slingshot power tied to distance and course edges", () => {
    const course = { width: 14, height: 8 };
    const pulled = golfPullFrom({ x: 4, y: 4 }, ball, course, 0);
    expect(pulled.aim).toBeCloseTo(0);
    expect(pulled.power).toBeGreaterThan(0.2);
    expect(golfPullFrom({ x: 3, y: 4 }, ball, course, 0).power).toBeGreaterThan(
      pulled.power,
    );
    expect(golfPullFrom({ x: 6, y: 4 }, ball, course, 0).aim).toBeCloseTo(
      Math.PI,
    );
    expect(golfPullFrom({ x: 5.05, y: 4 }, ball, course, 0.7)).toEqual({
      aim: 0.7,
      power: 0,
    });
  });

  it("rotates the orbit camera naturally and clamps polar angles", () => {
    const offset = { x: 0, y: 6, z: 8 };
    const radius = Math.hypot(offset.x, offset.y, offset.z);
    const turned = orbitGolfOffset(offset, 100, 0, 390, 0.35, 1.35);
    expect(Math.hypot(turned.x, turned.y, turned.z)).toBeCloseTo(radius);
    expect(turned.y).toBeCloseTo(offset.y);
    expect(turned.x).toBeLessThan(0);
    const draggedUp = orbitGolfOffset(offset, 0, -100000, 390, 0.35, 1.35);
    expect(Math.acos(draggedUp.y / radius)).toBeCloseTo(1.35);
    const draggedDown = orbitGolfOffset(offset, 0, 100000, 390, 0.35, 1.35);
    expect(Math.acos(draggedDown.y / radius)).toBeCloseTo(0.35);
  });
});

describe("golf first-drag demo and locator ring", () => {
  it("points the demo opposite the aimed shot and stores seen state safely", () => {
    expect(golfDemoEndPoint(ball, 0)).toEqual({ x: 4.1, y: 4 });
    expect(golfDemoEndPoint(ball, Math.PI / 2).y).toBeCloseTo(3.1);
    expect(golfDemoSeen()).toBe(false);
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      sessionStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, value),
      },
    });
    expect(golfDemoSeen()).toBe(false);
    expect(() => markGolfDemoSeen()).not.toThrow();
    expect(golfDemoSeen()).toBe(true);
    expect(() => markGolfDemoSeen()).not.toThrow();
  });

  it("pulses the active locator ring periodically and settles for reduced motion", () => {
    const peak = golfLocatorPulse(0.26, false, true);
    expect(peak.opacity).toBeCloseTo(1);
    expect(peak.scale).toBeCloseTo(1.02);
    const rest = golfLocatorPulse(1.6, false, true);
    expect(rest.opacity).toBeCloseTo(0.46);
    const fading = golfLocatorPulse(0.8, false, true);
    expect(fading.opacity).toBeGreaterThan(rest.opacity);
    expect(fading.opacity).toBeLessThan(peak.opacity);
    expect(
      golfLocatorPulse(GOLF_LOCATOR_CYCLE_SECONDS + 0.1, false, true).opacity,
    ).toBeCloseTo(golfLocatorPulse(0.1, false, true).opacity);
    const reduced = golfLocatorPulse(0.1, true, true);
    expect(golfLocatorPulse(1.4, true, true)).toEqual(reduced);
    expect(reduced.opacity).toBeGreaterThan(0.9);
    expect(reduced.scale).toBe(1);
    const inactive = golfLocatorPulse(0.26, false, false);
    expect(inactive.scale).toBe(1);
    expect(inactive.opacity).toBeLessThan(0.7);
  });
});

describe("golf live lead summary", () => {
  it("adds unfinished strokes while putting and uses locked totals afterwards", () => {
    expect(golfLiveTotal(player([2], 2), "putting")).toBe(4);
    expect(golfLiveTotal(player([2], 2), "scorecard")).toBe(2);
    expect(
      golfLeadSummary([player([2], 1), player([3], 0)], 0, "putting"),
    ).toMatchObject({ strokes: 1, total: 3, lead: "平杆", leadKind: "even" });
    expect(
      golfLeadSummary([player([2], 0), player([3], 1)], 0, "putting"),
    ).toMatchObject({ strokes: 0, total: 2, lead: "领先 2 杆", leadKind: "ahead" });
    expect(
      golfLeadSummary([player([2], 0), player([3], 1)], 1, "putting"),
    ).toMatchObject({ strokes: 1, total: 4, lead: "落后 2 杆", leadKind: "behind" });
    expect(
      golfLeadSummary([player([2, 3], 3), player([4, 2], 2)], 0, "finished"),
    ).toMatchObject({ strokes: 5, total: 5, lead: "领先 1 杆", leadKind: "ahead" });
    expect(
      golfLeadSummary([player([2], 1)], 0, "putting"),
    ).toMatchObject({ lead: "", leadKind: "solo", strokes: 1, total: 3 });
    expect(golfLeadSummary([player([], 0)], 1, "putting")).toBeNull();
  });
});

function stubCompactMatchMedia() {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === "(max-height: 560px)",
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
}

describe("golf table SSR shells", () => {
  it("keeps the desktop 2D table header, scores and controls", () => {
    const html = renderToStaticMarkup(<GolfTable {...tableProps()} />);
    expect(html).toContain("party-game golf-table");
    expect(html).toContain('aria-label="迷你高尔夫"');
    expect(html).toContain("标准杆");
    expect(html).toContain("跟球");
    expect(html).toContain("重置球位 R");
    expect(html).toContain("方向");
    expect(html).toContain("推杆");
    expect(html).toContain('class="party-game-scores"');
    expect(html).toContain("果岭");
    expect(html).not.toContain("golf-immersive");
  });

  it("collapses 2D scores and tools into the compact corner HUD", () => {
    stubCompactMatchMedia();
    const html = renderToStaticMarkup(<GolfTable {...tableProps()} />);
    expect(html).toContain("golf-immersive");
    expect(html).toContain("golf-mini-score");
    expect(html).toContain("golf-tool-toggle");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("工具");
    expect(html).toContain("你");
    expect(html).toContain("平杆");
    expect(html).toContain("果岭");
    expect(html).not.toContain('class="party-game-scores"');
    expect(html).not.toContain("跟球");
  });

  it("renders the desktop 3D shell without browser access during SSR", () => {
    const props = tableProps();
    const html = renderToStaticMarkup(
      <GolfTable3D
        {...props}
        environment="coast"
        quality="balanced"
        onRendererToggle={() => {}}
        onUnavailable={() => {}}
      />,
    );
    expect(html).toContain('aria-label="迷你高尔夫 3D"');
    expect(html).toContain("golf-3d-host");
    expect(html).toContain("正在加载 3D 球场");
    expect(html).toContain("WASD 移动镜头，QE 旋转");
    expect(html).toContain("视角复位");
    expect(html).toContain("重置球位 R");
    expect(html).toContain('aria-label="切换到 2D 渲染"');
    expect(html).toContain('class="party-game-scores"');
    expect(html).toContain("方向");
  });

  it("collapses 3D camera tools and scores into corner HUD chips", () => {
    stubCompactMatchMedia();
    const props = tableProps();
    const html = renderToStaticMarkup(
      <GolfTable3D
        {...props}
        environment="coast"
        quality="balanced"
        onRendererToggle={() => {}}
        onUnavailable={() => {}}
      />,
    );
    expect(html).toContain("golf-immersive");
    expect(html).toContain("golf-mini-score");
    expect(html).toContain("镜头");
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("标准杆");
    expect(html).toContain("平杆");
    expect(html).not.toContain("WASD 移动镜头");
    expect(html).not.toContain("转动视角");
    expect(html).not.toContain('class="party-game-scores"');
  });
});
