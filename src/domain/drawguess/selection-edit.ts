import {
  drawWidth,
  drawHeight,
  drawStrokeLimit,
  drawPointLimit,
  type DrawStroke,
  type DrawPoint,
} from "./types";
import {
  outline,
  polygonContains,
  moveSelection,
  selectionBounds,
} from "./canvas-selection";

export type Transform = { scale: number; angle: number; origin: DrawPoint };
export type Cut = { polygon: DrawPoint[]; seed: string };
type Edit = {
  ids: string[];
  dx: number;
  dy: number;
  cut?: Cut;
  transform?: Transform;
  remove?: boolean;
};

function pathOf(s: DrawStroke) {
  const points = outline(s);
  if (s.polyline || (s.tool && s.tool !== "brush") || points.length < 3)
    return points;
  // Match the quadratic midpoints used by the freehand renderer.
  const path = [points[0]!];
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = path.at(-1)!,
      [a, b] = points[i]!,
      [u, v] = points[i + 1]!;
    const n = Math.min(
      12,
      Math.max(
        1,
        Math.ceil(Math.hypot(x - a + (u - a) / 2, y - b + (v - b) / 2) ** 0.5),
      ),
    );
    for (let j = 1; j <= n; j++) {
      const t = j / n,
        r = 1 - t;
      path.push([
        r * r * x + 2 * r * t * a + (t * t * (a + u)) / 2,
        r * r * y + 2 * r * t * b + (t * t * (b + v)) / 2,
      ]);
    }
  }
  path.push(points.at(-1)!);
  return path;
}

function split(path: DrawPoint[], polygon: DrawPoint[]) {
  const pieces: { inside: boolean; points: DrawPoint[] }[] = [];
  if (path.length === 1)
    return [{ inside: polygonContains(path[0]!, polygon), points: path }];
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i - 1]!,
      [u, v] = path[i]!,
      dx = u - x,
      dy = v - y;
    const times = [0, 1];
    for (let j = 0; j < polygon.length; j++) {
      const [a, b] = polygon[j]!,
        [c, d] = polygon[(j + 1) % polygon.length]!;
      const det = dx * (d - b) - dy * (c - a);
      if (!det) continue;
      const t = ((a - x) * (d - b) - (b - y) * (c - a)) / det,
        k = ((a - x) * dy - (b - y) * dx) / det;
      if (t > 0 && t < 1 && k >= 0 && k <= 1) times.push(t);
    }
    times.sort((a, b) => a - b);
    const at = (t: number): DrawPoint => [x + dx * t, y + dy * t];
    for (let j = 1; j < times.length; j++) {
      const a = times[j - 1]!,
        b = times[j]!;
      if (b - a < 1e-7) continue;
      const inside = polygonContains(at((a + b) / 2), polygon);
      const prev = pieces.at(-1);
      if (prev?.inside === inside) prev.points.push(at(b));
      else pieces.push({ inside, points: [at(a), at(b)] });
      if (pieces.length > drawStrokeLimit)
        throw new Error("交点太多，请缩小裁切范围");
    }
  }
  return pieces;
}

export function cutSelection(strokes: DrawStroke[], ids: string[], cut: Cut) {
  const selected: string[] = [],
    result: DrawStroke[] = [];
  const used = new Set(strokes.map((s) => s.id));
  let next = 0;
  const fresh = () => {
    let id: string;
    do {
      id = cut.seed + "-" + next++;
    } while (used.has(id));
    used.add(id);
    return id;
  };
  for (const s of strokes) {
    if (
      !ids.includes(s.id) ||
      s.tool === "eraser" ||
      s.ink === "erase" ||
      s.tool === "text" ||
      s.tool === "sticker"
    ) {
      result.push(s);
      continue;
    }
    const parts = split(pathOf(s), cut.polygon);
    if (!parts.some((p) => p.inside)) {
      result.push(s);
      continue;
    }
    if (parts.length === 1) {
      selected.push(s.id);
      result.push(s);
      continue;
    }
    for (const p of parts) {
      const id = fresh();
      if (p.inside) selected.push(id);
      result.push({
        ...s,
        id,
        tool: "brush",
        polyline: true,
        points: p.points,
      });
    }
    if (result.length > drawStrokeLimit)
      throw new Error("笔画太多，请缩小裁切范围");
  }
  if (
    result.length > drawStrokeLimit ||
    result.reduce((n, s) => n + s.points.length, 0) > drawPointLimit
  )
    throw new Error("画布空间不足，请缩小裁切范围");
  return { strokes: result, ids: selected };
}

export function editSelection(strokes: DrawStroke[], edit: Edit) {
  const { ids, strokes: base } = edit.cut
    ? cutSelection(strokes, edit.ids, edit.cut)
    : { ids: edit.ids, strokes };
  if (edit.remove && edit.cut) return base.filter((s) => !ids.includes(s.id));
  if (!edit.transform) return moveSelection(base, ids, edit.dx, edit.dy);
  const {
    angle,
    scale,
    origin: [x, y],
  } = edit.transform;
  const a = Math.cos(angle) * scale,
    b = Math.sin(angle) * scale;
  const changed = base.map((s): DrawStroke => {
    if (!ids.includes(s.id)) return s;
    const shape = !!angle && (s.tool === "rect" || s.tool === "ellipse");
    const glyph = s.tool === "sticker" || s.tool === "text";
    const points = (shape ? outline(s) : s.points).map(([u, v]): DrawPoint => [
      x + (u - x) * a - (v - y) * b,
      y + (u - x) * b + (v - y) * a,
    ]);
    return {
      ...s,
      points,
      width: Math.max(
        1,
        Math.min(48, (s.width ?? (s.tool === "sticker" ? 12 : 6)) * scale),
      ),
      ...(shape ? { tool: "brush", polyline: true } : {}),
      ...(glyph ? { rotation: (s.rotation ?? 0) + angle } : {}),
    };
  });
  const box = selectionBounds(changed, ids);
  if (
    !box ||
    box.right - box.left > drawWidth ||
    box.bottom - box.top > drawHeight ||
    changed.reduce((n, s) => n + s.points.length, 0) > drawPointLimit
  )
    return strokes;
  const dx = Math.max(-box.left, Math.min(0, drawWidth - box.right)),
    dy = Math.max(-box.top, Math.min(0, drawHeight - box.bottom));
  return changed.map((s) =>
    ids.includes(s.id)
      ? {
          ...s,
          points: s.points.map(([u, v]): DrawPoint => [
            Math.round((u + dx) * 100) / 100,
            Math.round((v + dy) * 100) / 100,
          ]),
        }
      : s,
  );
}
