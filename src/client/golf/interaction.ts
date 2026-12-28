import type { GolfCourse, GolfPoint } from "../../domain/golf/types";
import { aimFromPointer, pullStrength } from "../pool/aim";

export type GolfCameraMode = "aim" | "orbit";
export type GolfPointerIntent = "pull" | "orbit" | "ignore";
export type GolfPullPhase = "arming" | "charging" | "cancelled";

export const GOLF_BALL_DRAG_RADIUS = 0.85;
export const GOLF_DRAG_MIN_DISTANCE = 0.16;
export const GOLF_MIN_POWER = 0.035;
export const GOLF_CANCEL_RADIUS = 0.3;
export const GOLF_PULL_RANGE = 3.8;
export const GOLF_TAP_SLOP = 8;
export const GOLF_DEMO_STORAGE_KEY = "golf:first-drag-demo";
let golfDemoSeenForSession = false;

export function golfPointerIntent(input: {
  cameraMode: GolfCameraMode;
  canPutt: boolean;
  cursor: GolfPoint | null;
  ball: GolfPoint | null;
  ballRadius?: number;
}): GolfPointerIntent {
  if (input.cameraMode !== "aim") return "ignore";
  if (!input.cursor || !input.ball || !input.canPutt) return "orbit";
  const distance = Math.hypot(
    input.cursor.x - input.ball.x,
    input.cursor.y - input.ball.y,
  );
  return distance <= (input.ballRadius ?? GOLF_BALL_DRAG_RADIUS)
    ? "pull"
    : "orbit";
}

export function golfTapAim(input: {
  cursor: GolfPoint | null;
  ball: GolfPoint | null;
  movedPx: number;
  canPutt: boolean;
}): number | null {
  if (!input.canPutt || !input.cursor || !input.ball) return null;
  if (input.movedPx > GOLF_TAP_SLOP) return null;
  return aimFromPointer(input.ball, input.cursor, 0.2);
}

export function golfPullFrom(
  cursor: GolfPoint,
  ball: GolfPoint,
  course: Pick<GolfCourse, "width" | "height">,
  fallbackAim: number,
): { aim: number; power: number } {
  const angle = aimFromPointer(cursor, ball, 0.1);
  if (angle === null) return { aim: fallbackAim, power: 0 };
  const x = Math.cos(angle);
  const y = Math.sin(angle);
  const toXEdge =
    x >= 0 ? ball.x / x : (course.width - ball.x) / -x;
  const toYEdge =
    y >= 0 ? ball.y / y : (course.height - ball.y) / -y;
  const range = Math.max(
    0.3,
    Math.min(GOLF_PULL_RANGE, toXEdge - 0.12, toYEdge - 0.12),
  );
  return {
    aim: angle,
    power: pullStrength(angle, ball, cursor, range),
  };
}

export function golfPullPhase(input: {
  power: number;
  distance: number;
  moved: number;
  latched?: boolean;
}): GolfPullPhase {
  if (input.latched) return "cancelled";
  if (input.moved <= GOLF_DRAG_MIN_DISTANCE) return "arming";
  if (
    input.distance <= GOLF_CANCEL_RADIUS ||
    input.power < GOLF_MIN_POWER
  )
    return "cancelled";
  return "charging";
}

export function golfPullCanShoot(input: {
  power: number;
  distance: number;
  moved: number;
  latched?: boolean;
}): boolean {
  return golfPullPhase(input) === "charging";
}

export function golfPullLabel(
  phase: GolfPullPhase,
  powerPercent: number,
  latched = false,
): string {
  if (phase === "arming") return "拖动蓄力";
  if (phase === "cancelled") return latched ? "已取消" : "松开取消";
  return `力度 ${powerPercent}%`;
}

export interface GolfOrbitOffset {
  x: number;
  y: number;
  z: number;
}

export function orbitGolfOffset(
  offset: GolfOrbitOffset,
  deltaX: number,
  deltaY: number,
  viewportHeight: number,
  minPolar: number,
  maxPolar: number,
): GolfOrbitOffset {
  const radius = Math.hypot(offset.x, offset.y, offset.z);
  if (radius < 1e-6) return { ...offset };
  const scale = (Math.PI * 2) / Math.max(1, viewportHeight);
  const theta = Math.atan2(offset.x, offset.z) - deltaX * scale;
  const currentPhi = Math.acos(Math.min(1, Math.max(-1, offset.y / radius)));
  const phi = Math.min(
    maxPolar,
    Math.max(minPolar, currentPhi - deltaY * scale),
  );
  const sinPhi = Math.sin(phi);
  return {
    x: radius * sinPhi * Math.sin(theta),
    y: radius * Math.cos(phi),
    z: radius * sinPhi * Math.cos(theta),
  };
}

export function golfDemoEndPoint(
  ball: GolfPoint,
  aim: number,
  distance = 0.9,
): GolfPoint {
  return {
    x: ball.x - Math.cos(aim) * distance,
    y: ball.y - Math.sin(aim) * distance,
  };
}

export function golfDemoSeen(): boolean {
  if (golfDemoSeenForSession) return true;
  try {
    if (typeof window === "undefined") return false;
    return window.sessionStorage.getItem(GOLF_DEMO_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function markGolfDemoSeen(): void {
  golfDemoSeenForSession = true;
  try {
    if (typeof window === "undefined") return;
    window.sessionStorage.setItem(GOLF_DEMO_STORAGE_KEY, "1");
  } catch {
    return;
  }
}
