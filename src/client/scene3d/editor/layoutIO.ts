import {
  DIORAMA_ITEMS,
  DIORAMA_LIMITS,
  sanitizeLayout,
  type DioramaKind,
  type DioramaLayout,
} from "../dioramaLayout";

export const KIND_LABELS: Record<DioramaKind, string> = {
  checkers: "跳棋",
  flight: "飞行棋",
};

export const DEFAULT_CONST_NAMES: Record<DioramaKind, string> = {
  checkers: "CHECKERS_LAYOUT_DEFAULT",
  flight: "FLIGHT_LAYOUT_DEFAULT",
};

type FieldKey = "x" | "z" | "ry" | "scale";
const FIELD_KEYS: FieldKey[] = ["x", "z", "ry", "scale"];

export interface LayoutImportSuccess {
  ok: true;
  kind: DioramaKind;
  layout: DioramaLayout;
  warnings: string[];
  /** "layout" for a single-scene object, "bundle" for `{checkers, flight}`. */
  source: "layout" | "bundle";
}

export interface LayoutImportFailure {
  ok: false;
  errors: string[];
}

export type LayoutImportResult = LayoutImportSuccess | LayoutImportFailure;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatNumber(value: number) {
  if (!Number.isFinite(value)) return "0";
  const rounded = Math.round(value * 10000) / 10000;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

/**
 * Parse JSON pasted by the user into the editor.
 *
 * Accepted shapes:
 * - a single-scene layout `{ pool: { x, z, ry, scale }, ... }` for `kind`
 * - a bundle `{ version?: number, checkers: {...}, flight: {...} }`, from
 *   which the entry matching `kind` is read
 *
 * Validation policy:
 * - malformed JSON, non-object top level, wrong value types and non-finite
 *   numbers are errors and nothing is applied;
 * - missing items/fields fall back to that item's built-in default with a
 *   warning;
 * - out-of-range numbers are clamped to `DIORAMA_LIMITS` with a warning;
 * - unknown keys are ignored with a warning.
 */
export function parseLayoutImport(
  text: string,
  kind: DioramaKind,
): LayoutImportResult {
  const label = `${KIND_LABELS[kind]}布景`;
  if (typeof text !== "string" || !text.trim()) {
    return { ok: false, errors: ["请输入要导入的 JSON 内容"] };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, errors: [`JSON 解析失败：${detail}`] };
  }
  if (!isPlainObject(parsed)) {
    return {
      ok: false,
      errors: ["顶层必须是 JSON 对象，不能是数组或基本类型"],
    };
  }

  const warnings: string[] = [];
  let record: Record<string, unknown>;
  let source: "layout" | "bundle";
  if ("checkers" in parsed || "flight" in parsed) {
    source = "bundle";
    for (const key of Object.keys(parsed)) {
      if (key !== "checkers" && key !== "flight" && key !== "version") {
        warnings.push(`忽略包装中的未知字段「${key}」`);
      }
    }
    const sub = parsed[kind];
    if (sub === undefined) {
      return {
        ok: false,
        errors: [`导入内容不包含${label}（缺少 "${kind}" 字段）`],
      };
    }
    if (!isPlainObject(sub)) {
      return {
        ok: false,
        errors: [`"${kind}" 字段必须是布局对象`],
      };
    }
    record = sub;
  } else {
    source = "layout";
    record = parsed;
  }

  const metas = DIORAMA_ITEMS[kind];
  const metaById = new Map(metas.map((meta) => [meta.id, meta]));
  for (const key of Object.keys(record)) {
    if (!metaById.has(key)) warnings.push(`忽略未知物件字段「${key}」`);
  }
  const knownCount = Object.keys(record).filter((key) => metaById.has(key)).length;
  if (knownCount === 0) {
    const sample = metas
      .slice(0, 3)
      .map((meta) => meta.id)
      .join("、");
    return {
      ok: false,
      errors: [
        `未找到${label}的物件字段（应以 ${sample} 等 id 为键）`,
      ],
    };
  }

  const errors: string[] = [];
  for (const meta of metas) {
    const value = record[meta.id];
    if (value === undefined) {
      warnings.push(`缺少物件「${meta.label}」(${meta.id})，将使用默认布局`);
      continue;
    }
    if (!isPlainObject(value)) {
      errors.push(`物件「${meta.label}」(${meta.id}) 必须是对象`);
      continue;
    }
    for (const key of Object.keys(value)) {
      if (!FIELD_KEYS.includes(key as FieldKey)) {
        warnings.push(`物件「${meta.label}」(${meta.id}) 的未知字段「${key}」已忽略`);
      }
    }
    for (const field of FIELD_KEYS) {
      const raw = value[field];
      if (raw === undefined) {
        warnings.push(`物件「${meta.label}」(${meta.id}) 缺少 ${field}，将使用默认值`);
        continue;
      }
      if (typeof raw !== "number" || !Number.isFinite(raw)) {
        errors.push(
          `物件「${meta.label}」(${meta.id}) 的 ${field} 必须是有限数字`,
        );
        continue;
      }
      const [min, max] = DIORAMA_LIMITS[field];
      if (raw < min || raw > max) {
        const clamped = Math.max(min, Math.min(max, raw));
        warnings.push(
          `物件「${meta.label}」(${meta.id}) 的 ${field}=${formatNumber(raw)} 超出范围 [${formatNumber(min)}, ${formatNumber(max)}]，将限制为 ${formatNumber(clamped)}`,
        );
      }
    }
  }
  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    kind,
    layout: sanitizeLayout(kind, record),
    warnings,
    source,
  };
}

/** Render the current scene layout as the TS constant in dioramaLayout.ts. */
export function generateDefaultLayoutCode(
  kind: DioramaKind,
  layout: DioramaLayout,
): string {
  const clean = sanitizeLayout(kind, layout);
  const lines = [
    `export const ${DEFAULT_CONST_NAMES[kind]}: DioramaLayout = {`,
  ];
  for (const meta of DIORAMA_ITEMS[kind]) {
    const p = clean[meta.id];
    lines.push(
      `  ${meta.id}: { x: ${formatNumber(p.x)}, z: ${formatNumber(p.z)}, ry: ${formatNumber(p.ry)}, scale: ${formatNumber(p.scale)} },`,
    );
  }
  lines.push("};");
  return lines.join("\n");
}

export function layoutToJson(layout: DioramaLayout): string {
  return JSON.stringify(layout, null, 2);
}

export function layoutsBundleToJson(
  layouts: Record<DioramaKind, DioramaLayout>,
): string {
  return JSON.stringify(
    {
      version: 1,
      checkers: layouts.checkers,
      flight: layouts.flight,
    },
    null,
    2,
  );
}

export function exportFileName(target: DioramaKind | "all"): string {
  return target === "all"
    ? "diorama-checkers-flight.json"
    : `diorama-${target}.json`;
}

export type Point2 = [number, number];

/** Andrew monotone chain hull (orientation-independent for point tests). */
export function convexHull2D(points: Point2[]): Point2[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const unique: Point2[] = [];
  for (const point of sorted) {
    const last = unique[unique.length - 1];
    if (
      !last ||
      Math.abs(point[0] - last[0]) > 1e-9 ||
      Math.abs(point[1] - last[1]) > 1e-9
    ) {
      unique.push(point);
    }
  }
  if (unique.length <= 2) return unique;
  const cross = (o: Point2, a: Point2, b: Point2) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Point2[] = [];
  for (const point of unique) {
    while (
      lower.length >= 2 &&
      cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 1e-9
    ) {
      lower.pop();
    }
    lower.push(point);
  }
  const upper: Point2[] = [];
  for (let index = unique.length - 1; index >= 0; index--) {
    const point = unique[index];
    while (
      upper.length >= 2 &&
      cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 1e-9
    ) {
      upper.pop();
    }
    upper.push(point);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

export function pointInConvexPolygon(
  x: number,
  y: number,
  polygon: Point2[],
): boolean {
  if (polygon.length < 3) return false;
  let sign = 0;
  for (let index = 0; index < polygon.length; index++) {
    const a = polygon[index];
    const b = polygon[(index + 1) % polygon.length];
    const cross = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
    if (Math.abs(cross) < 1e-7) continue;
    const current = cross > 0 ? 1 : -1;
    if (sign === 0) sign = current;
    else if (current !== sign) return false;
  }
  return true;
}
