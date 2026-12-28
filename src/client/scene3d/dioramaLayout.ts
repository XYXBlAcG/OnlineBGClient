import * as THREE from "three";

export type DioramaKind = "checkers" | "flight";

export interface DioramaPlacement {
  x: number;
  z: number;
  /** Rotation around Y, in radians. */
  ry: number;
  scale: number;
}

export type DioramaLayout = Record<string, DioramaPlacement>;

export interface DioramaItemMeta {
  id: string;
  label: string;
  /** Ground footprint radius used to keep moved items inside the camera frame. */
  pad?: number;
  /** Visual top height (at scale 1) used for framing. */
  tall?: number;
  /** Pencil-like props: local offset from anchor (tip) to the far end. */
  reach?: [number, number, number];
  /** Pole props: local shaft height (top sits 0.25 above it). */
  pole?: number;
}

export const DIORAMA_TITLES: Record<DioramaKind, string> = {
  checkers: "跳棋布景",
  flight: "飞行棋布景",
};

export const CHECKERS_ITEMS: DioramaItemMeta[] = [
  { id: "pool", label: "泳池", pad: 2.8, tall: 1.4 },
  { id: "door", label: "光门", pad: 1.8, tall: 4.4 },
  { id: "king", label: "大棋子", pad: 1.2, tall: 2.3 },
  { id: "clock", label: "闹钟", pad: 1.0, tall: 1.8 },
  { id: "plant", label: "盆栽", pad: 0.8, tall: 1.5 },
  { id: "books", label: "书堆", pad: 1.5, tall: 1.3 },
  { id: "pencil", label: "铅笔", pad: 0.6, tall: 0.8, reach: [-2.3, 0.98, -1.3] },
  { id: "frontBook", label: "画册与方块", pad: 1.4, tall: 1.0 },
  { id: "mustardBlock", label: "芥末方块", pad: 0.45, tall: 0.9 },
  { id: "coralBlock", label: "珊瑚方块", pad: 0.55, tall: 1.0 },
  { id: "skyBlock", label: "天蓝方块", pad: 0.45, tall: 0.85 },
  { id: "ball", label: "沙滩球", pad: 0.6, tall: 0.9 },
];

export const FLIGHT_ITEMS: DioramaItemMeta[] = [
  { id: "globe", label: "地球仪", pad: 1.5, tall: 3.05 },
  { id: "suitcase", label: "行李箱", pad: 1.4, tall: 1.4 },
  { id: "ring", label: "泳圈", pad: 1.2, tall: 2.0 },
  { id: "compass", label: "罗盘", pad: 1.0, tall: 1.0 },
  { id: "clock", label: "闹钟", pad: 1.0, tall: 1.8 },
  { id: "leftPole", label: "左灯杆", pad: 0.5, pole: 2.45 },
  { id: "door", label: "光门", pad: 1.7, tall: 4.3 },
  { id: "apple", label: "苹果台", pad: 1.0, tall: 1.4 },
  { id: "books", label: "书堆", pad: 1.5, tall: 1.3 },
  { id: "pencil", label: "铅笔", pad: 0.6, tall: 0.9, reach: [2.55, 0, 1.3] },
  { id: "rightPole", label: "右灯杆", pad: 0.5, pole: 2.55 },
  { id: "leftPost", label: "左后灯柱", pad: 0.5, pole: 2.3 },
  { id: "rightPost", label: "右后灯柱", pad: 0.5, pole: 2.4 },
  { id: "ball", label: "沙滩球", pad: 0.6, tall: 0.85 },
];

export const DIORAMA_ITEMS: Record<DioramaKind, DioramaItemMeta[]> = {
  checkers: CHECKERS_ITEMS,
  flight: FLIGHT_ITEMS,
};

export const CHECKERS_LAYOUT_DEFAULT: DioramaLayout = {
  pool: { x: -7.35, z: -6.6, ry: 0.1, scale: 1 },
  door: { x: 7.75, z: -6.75, ry: -0.52, scale: 1 },
  king: { x: 9.45, z: -2.5, ry: -0.34, scale: 1 },
  clock: { x: 9.6, z: 1.2, ry: -0.5, scale: 1 },
  plant: { x: -9.1, z: -2.3, ry: 0.4, scale: 1 },
  books: { x: -8.7, z: 0.95, ry: 0.3, scale: 1 },
  pencil: { x: -7.15, z: 2.75, ry: 0, scale: 1 },
  frontBook: { x: -6.9, z: 5.5, ry: 0.34, scale: 1 },
  mustardBlock: { x: -5.35, z: 6.0, ry: 0.42, scale: 1 },
  coralBlock: { x: 6.15, z: 5.0, ry: -0.25, scale: 1 },
  skyBlock: { x: 6.9, z: 5.7, ry: 0.4, scale: 1 },
  ball: { x: 5.0, z: 6.25, ry: 0, scale: 1 },
};

export const FLIGHT_LAYOUT_DEFAULT: DioramaLayout = {
  globe: { x: -11.7, z: -5.6, ry: 0.5, scale: 1 },
  suitcase: { x: -11.5, z: -2.8, ry: 0.28, scale: 1 },
  ring: { x: -10.45, z: 0.35, ry: 0, scale: 0.9 },
  compass: { x: -11.7, z: 3.05, ry: 0.9, scale: 1 },
  clock: { x: -10.85, z: 5.35, ry: 0.45, scale: 1 },
  leftPole: { x: -11.35, z: 6.9, ry: 0, scale: 1 },
  door: { x: 11.8, z: -5.7, ry: -0.55, scale: 1 },
  apple: { x: 11.35, z: 0.1, ry: -0.45, scale: 1 },
  books: { x: 11.6, z: 3.2, ry: -0.3, scale: 1 },
  pencil: { x: 10.1, z: 2.45, ry: 0, scale: 1 },
  rightPole: { x: 11.85, z: 6.8, ry: 0, scale: 1 },
  leftPost: { x: -13.45, z: -7.0, ry: 0, scale: 1 },
  rightPost: { x: 14.35, z: -7.1, ry: 0, scale: 1 },
  ball: { x: 10.05, z: 5.6, ry: 0, scale: 1 },
};

export const DIORAMA_DEFAULTS: Record<DioramaKind, DioramaLayout> = {
  checkers: CHECKERS_LAYOUT_DEFAULT,
  flight: FLIGHT_LAYOUT_DEFAULT,
};

/** Hand-tuned framing points for the default layouts. */
export const DIORAMA_BASE_FIT: Record<DioramaKind, [number, number, number][]> = {
  checkers: [
    [-10.3, 1.4, -8.95],
    [-10.25, 2.1, 0.95],
    [-8.45, 1.0, 6.75],
    [-5.3, 0.6, 6.6],
    [5.05, 0.8, 6.7],
    [7.1, 0.9, 6.3],
    [10.55, 1.7, 1.2],
    [10.5, 0.8, -2.5],
    [10.1, 0.3, -8.65],
    [7.8, 4.3, -6.75],
    [5.6, 1.0, -6.05],
    [0, 0.6, -9.0],
  ],
  flight: [
    [-13.2, 0.5, -6.4],
    [-12.9, 2.2, -6.2],
    [-11.7, 3.15, -5.6],
    [-12.3, 0.5, 7.1],
    [-11.35, 2.85, 6.9],
    [-10.9, 1.2, 5.9],
    [10.1, 0.5, -6.6],
    [13.55, 1.5, -5.9],
    [13.5, 0.4, -4.9],
    [11.8, 4.35, -5.7],
    [13.3, 1.3, 4.3],
    [11.85, 2.9, 6.8],
    [10.3, 0.7, 6.1],
    [-13.5, 2.7, -7.05],
    [-13.8, 2.3, -1.4],
    [-14.1, 2.35, -4.95],
    [-12.85, 2.4, 2.75],
    [14.35, 2.9, -7.1],
    [14.2, 2.35, -1.55],
    [14.7, 2.4, -5.0],
    [13.2, 2.45, 2.65],
  ],
};

export const DIORAMA_STORAGE_KEY = "onlinebg.dioramaLayout.v1";

export const DIORAMA_LIMITS = {
  x: [-26, 26],
  z: [-26, 26],
  ry: [-Math.PI, Math.PI],
  scale: [0.35, 2.4],
} as const;

export function rotateXZ(x: number, z: number, ry: number): [number, number] {
  const cos = Math.cos(ry);
  const sin = Math.sin(ry);
  return [x * cos + z * sin, -x * sin + z * cos];
}

export function placementMatrix(p: DioramaPlacement): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(p.x, 0, p.z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.ry),
    new THREE.Vector3(p.scale, p.scale, p.scale),
  );
}

export function cloneLayout(layout: DioramaLayout): DioramaLayout {
  const copy: DioramaLayout = {};
  for (const [id, p] of Object.entries(layout)) copy[id] = { ...p };
  return copy;
}

export function sameLayout(a: DioramaLayout, b: DioramaLayout) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    const pa = a[key];
    const pb = b[key];
    if (!pa || !pb) return false;
    if (
      Math.abs(pa.x - pb.x) > 1e-4 ||
      Math.abs(pa.z - pb.z) > 1e-4 ||
      Math.abs(pa.ry - pb.ry) > 1e-4 ||
      Math.abs(pa.scale - pb.scale) > 1e-4
    )
      return false;
  }
  return true;
}

function finite(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function sanitizeLayout(kind: DioramaKind, raw: unknown): DioramaLayout {
  const defaults = DIORAMA_DEFAULTS[kind];
  const layout = cloneLayout(defaults);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return layout;
  const record = raw as Record<string, unknown>;
  const limits = DIORAMA_LIMITS;
  for (const meta of DIORAMA_ITEMS[kind]) {
    const value = record[meta.id];
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const item = value as Record<string, unknown>;
    const base = defaults[meta.id];
    layout[meta.id] = {
      x: Math.max(
        limits.x[0],
        Math.min(limits.x[1], finite(item.x, base.x)),
      ),
      z: Math.max(
        limits.z[0],
        Math.min(limits.z[1], finite(item.z, base.z)),
      ),
      ry: Math.max(
        limits.ry[0],
        Math.min(limits.ry[1], finite(item.ry, base.ry)),
      ),
      scale: Math.max(
        limits.scale[0],
        Math.min(limits.scale[1], finite(item.scale, base.scale)),
      ),
    };
  }
  return layout;
}

const FOOTPRINT_CORNERS = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
] as const;

function itemFitPoints(meta: DioramaItemMeta, p: DioramaPlacement) {
  const points: THREE.Vector3[] = [];
  const s = p.scale;
  const pad = (meta.pad ?? 1) * s;
  const tall = (meta.tall ?? meta.pole ?? 0.8) * s;
  const topY = meta.pole ? 0.25 * s + meta.pole * s : tall;
  for (const [sx, sz] of FOOTPRINT_CORNERS) {
    const [wx, wz] = rotateXZ(sx * pad, sz * pad, p.ry);
    points.push(new THREE.Vector3(p.x + wx, 0.3, p.z + wz));
    points.push(new THREE.Vector3(p.x + wx, topY, p.z + wz));
  }
  points.push(new THREE.Vector3(p.x, topY, p.z));
  if (meta.reach) {
    const [dx, dy, dz] = meta.reach;
    const [wx, wz] = rotateXZ(dx * s, dz * s, p.ry);
    points.push(new THREE.Vector3(p.x + wx, dy * s, p.z + wz));
  }
  return points;
}

/**
 * Camera framing points: the hand-tuned default points plus the current
 * bounds of any item that has been moved or rescaled, so edits never clip.
 */
export function dioramaFitPoints(
  kind: DioramaKind,
  layout: DioramaLayout,
): THREE.Vector3[] {
  const points = DIORAMA_BASE_FIT[kind].map(
    ([x, y, z]) => new THREE.Vector3(x, y, z),
  );
  const defaults = DIORAMA_DEFAULTS[kind];
  for (const meta of DIORAMA_ITEMS[kind]) {
    const p = layout[meta.id];
    if (!p) continue;
    const base = defaults[meta.id];
    if (
      Math.abs(p.x - base.x) < 0.05 &&
      Math.abs(p.z - base.z) < 0.05 &&
      Math.abs(p.ry - base.ry) < 0.05 &&
      Math.abs(p.scale - base.scale) < 0.02
    )
      continue;
    points.push(...itemFitPoints(meta, p));
  }
  return points;
}

/** World-space bounds of every item (used by the editor to frame the scene). */
export function allItemFitPoints(
  kind: DioramaKind,
  layout: DioramaLayout,
): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];
  for (const meta of DIORAMA_ITEMS[kind]) {
    const p = layout[meta.id];
    if (p) points.push(...itemFitPoints(meta, p));
  }
  return points;
}
