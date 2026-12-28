export interface Camera25D {
  tilt: number;
  distance: number;
  scale: number;
  cx: number;
  cy: number;
}

export interface Point25D {
  x: number;
  y: number;
  scale: number;
}

export function createCamera25D({
  tiltDeg,
  distance,
  scale,
  cx,
  cy,
}: {
  tiltDeg: number;
  distance: number;
  scale: number;
  cx: number;
  cy: number;
}): Camera25D {
  return {
    tilt: (tiltDeg * Math.PI) / 180,
    distance,
    scale,
    cx,
    cy,
  };
}

export function projectPoint(
  camera: Camera25D,
  u: number,
  v: number,
  z = 0,
): Point25D {
  const sin = Math.sin(camera.tilt);
  const cos = Math.cos(camera.tilt);
  const near = v * sin + z * cos;
  const scale = (camera.scale * camera.distance) / (camera.distance - near);
  return {
    x: camera.cx + u * scale,
    y: camera.cy + (v * cos - z * sin) * scale,
    scale,
  };
}

export function planeSquash(camera: Camera25D) {
  return Math.cos(camera.tilt);
}

export function rotatePoint(
  x: number,
  y: number,
  cx: number,
  cy: number,
  degrees: number,
): [number, number] {
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = x - cx;
  const dy = y - cy;
  return [cx + dx * cos - dy * sin, cy + dx * sin + dy * cos];
}

export function convexHull(points: [number, number][]): [number, number][] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (sorted.length <= 2) return sorted;
  const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  for (const point of sorted) {
    while (
      lower.length >= 2 &&
      cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0
    )
      lower.pop();
    lower.push(point);
  }
  const upper: [number, number][] = [];
  for (let index = sorted.length - 1; index >= 0; index--) {
    const point = sorted[index];
    while (
      upper.length >= 2 &&
      cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0
    )
      upper.pop();
    upper.push(point);
  }
  lower.pop();
  upper.pop();
  return lower.concat(upper);
}

export function expandConvexPolygon(
  polygon: [number, number][],
  amount: number,
): [number, number][] {
  if (polygon.length < 3) return polygon;
  let area = 0;
  for (let index = 0; index < polygon.length; index++) {
    const [x1, y1] = polygon[index];
    const [x2, y2] = polygon[(index + 1) % polygon.length];
    area += x1 * y2 - x2 * y1;
  }
  const sign = area >= 0 ? 1 : -1;
  const lines: { point: [number, number]; dir: [number, number] }[] = [];
  for (let index = 0; index < polygon.length; index++) {
    const a = polygon[index];
    const b = polygon[(index + 1) % polygon.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const length = Math.hypot(dx, dy) || 1;
    const nx = (sign * dy) / length;
    const ny = (sign * -dx) / length;
    lines.push({
      point: [a[0] + nx * amount, a[1] + ny * amount],
      dir: [dx, dy],
    });
  }
  const result: [number, number][] = [];
  for (let index = 0; index < lines.length; index++) {
    const previous = lines[(index + lines.length - 1) % lines.length];
    const current = lines[index];
    const [p1x, p1y] = previous.point;
    const [d1x, d1y] = previous.dir;
    const [p2x, p2y] = current.point;
    const [d2x, d2y] = current.dir;
    const denominator = d1x * d2y - d1y * d2x;
    if (Math.abs(denominator) < 1e-6) {
      result.push(current.point);
      continue;
    }
    const t = ((p2x - p1x) * d2y - (p2y - p1y) * d2x) / denominator;
    result.push([p1x + d1x * t, p1y + d1y * t]);
  }
  return result;
}

function projectPath(camera: Camera25D, points: [number, number][], z = 0) {
  return points
    .map(([u, v], index) => {
      const projected = projectPoint(camera, u, v, z);
      return `${index ? "L" : "M"}${projected.x.toFixed(2)} ${projected.y.toFixed(2)}`;
    })
    .join(" ");
}

export function roundedPolygonPath(
  camera: Camera25D,
  polygon: [number, number][],
  radius: number,
): string {
  const count = polygon.length;
  if (count < 3) return "";
  const commands: string[] = [];
  for (let index = 0; index < count; index++) {
    const previous = polygon[(index + count - 1) % count];
    const current = polygon[index];
    const next = polygon[(index + 1) % count];
    const prevLength = Math.hypot(current[0] - previous[0], current[1] - previous[1]);
    const nextLength = Math.hypot(next[0] - current[0], next[1] - current[1]);
    const trim = Math.min(radius, prevLength / 2, nextLength / 2);
    const start: [number, number] = [
      current[0] + ((previous[0] - current[0]) / (prevLength || 1)) * trim,
      current[1] + ((previous[1] - current[1]) / (prevLength || 1)) * trim,
    ];
    const end: [number, number] = [
      current[0] + ((next[0] - current[0]) / (nextLength || 1)) * trim,
      current[1] + ((next[1] - current[1]) / (nextLength || 1)) * trim,
    ];
    const projectedStart = projectPoint(camera, start[0], start[1]);
    commands.push(
      `${index === 0 ? "M" : "L"}${projectedStart.x.toFixed(2)} ${projectedStart.y.toFixed(2)}`,
    );
    const control = projectPoint(camera, current[0], current[1]);
    const projectedEnd = projectPoint(camera, end[0], end[1]);
    commands.push(
      `Q${control.x.toFixed(2)} ${control.y.toFixed(2)} ${projectedEnd.x.toFixed(2)} ${projectedEnd.y.toFixed(2)}`,
    );
  }
  return `${commands.join(" ")} Z`;
}

export function roundedRectPath(
  camera: Camera25D,
  u0: number,
  v0: number,
  u1: number,
  v1: number,
  radius: number,
  z = 0,
): string {
  const r = Math.min(radius, (u1 - u0) / 2, (v1 - v0) / 2);
  const segments: [number, number][] = [];
  const arc = (
    cx: number,
    cy: number,
    from: number,
    to: number,
    steps = 7,
  ) => {
    for (let index = 0; index <= steps; index++) {
      const angle = from + ((to - from) * index) / steps;
      segments.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
    }
  };
  arc(u1 - r, v0 + r, -Math.PI / 2, 0);
  arc(u1 - r, v1 - r, 0, Math.PI / 2);
  arc(u0 + r, v1 - r, Math.PI / 2, Math.PI);
  arc(u0 + r, v0 + r, Math.PI, Math.PI * 1.5);
  return `${projectPath(camera, segments, z)} Z`;
}

export function projectedPolyline(
  camera: Camera25D,
  points: [number, number][],
  z = 0,
  close = false,
) {
  return `${projectPath(camera, points, z)}${close ? " Z" : ""}`;
}

export function projectedPointPath(
  camera: Camera25D,
  points: [number, number][],
  z = 0,
) {
  return points.map(([u, v], index) => {
    const point = projectPoint(camera, u, v, z);
    return `${index ? "L" : "M"}${point.x.toFixed(2)} ${point.y.toFixed(2)}`;
  }).join(" ");
}
