import { selectionBounds } from "../../domain/drawguess/canvas-selection";
import {
  drawWidth,
  drawHeight,
  type DrawPoint,
} from "../../domain/drawguess/types";
import type { Transform } from "../../domain/drawguess/selection-edit";
type Box = NonNullable<ReturnType<typeof selectionBounds>>;
export type Drag = {
  start: DrawPoint;
  current: DrawPoint;
  handle?: Handle;
  snap?: boolean;
};
type Handle = {
  position: DrawPoint;
  origin: DrawPoint;
  cursor: string;
  rotate?: boolean;
};
function handles(b: Box): Handle[] {
  const x = (b.left + b.right) / 2,
    y = (b.top + b.bottom) / 2;
  const result: Handle[] = [];
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const u = i < 0 ? b.left : b.right,
        v = j < 0 ? b.top : b.bottom;
      result.push({
        position: [
          Math.min(drawWidth - 7, Math.max(7, u + i * 10)),
          Math.min(drawHeight - 7, Math.max(7, v + j * 10)),
        ],
        origin: [2 * x - u, 2 * y - v],
        cursor: i === j ? "nwse-resize" : "nesw-resize",
      });
    }
  result.push({
    position: [
      Math.max(10, Math.min(drawWidth - 10, x)),
      b.top > 48
        ? b.top - 38
        : b.bottom < drawHeight - 48
          ? b.bottom + 38
          : b.top + 34,
    ],
    origin: [x, y],
    cursor: "alias",
    rotate: true,
  });
  return result;
}
export function hitHandle(box: Box | undefined, x: number, y: number) {
  if (!box) return;
  return handles(box).find(
    ({ position: [u, v] }) => Math.hypot(x - u, y - v) <= 12,
  );
}
export function dragTransform({
  handle,
  start,
  current,
  snap,
}: Drag): Transform | undefined {
  if (!handle) return;
  const { origin, rotate } = handle,
    [x, y] = origin;
  const u = start[0] - x,
    v = start[1] - y,
    a = current[0] - x,
    b = current[1] - y;
  const angle = Math.atan2(u * b - v * a, u * a + v * b);
  const step = Math.PI / 12;
  return {
    origin,
    scale: rotate
      ? 1
      : Math.max(0.1, Math.min(8, (a * u + b * v) / (u * u + v * v || 1))),
    angle: rotate ? (snap ? Math.round(angle / step) * step : angle) : 0,
  };
}
export function paintHandles(
  ctx: CanvasRenderingContext2D,
  b: Box,
  pointer?: DrawPoint,
) {
  if (pointer) {
    const x = (b.left + b.right) / 2,
      y = (b.top + b.bottom) / 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(...pointer);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const [u, v] of [[x, y] as DrawPoint, pointer]) {
      ctx.beginPath();
      ctx.arc(u, v, 5, 0, 2 * Math.PI);
      ctx.fillStyle = "#fff";
      ctx.fill();
      ctx.stroke();
    }
    return;
  }
  ctx.setLineDash([]);
  ctx.lineWidth = 2.5;
  for (const {
    position: [x, y],
    rotate,
  } of handles(b)) {
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    if (rotate) {
      ctx.moveTo(x, y);
      ctx.lineTo(x, y > b.bottom ? b.bottom + 7 : b.top - 7);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 11, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 5, 0.1, Math.PI * 1.8);
      ctx.lineTo(x + 5, y - 8);
      ctx.stroke();
    } else {
      ctx.rect(x - 6, y - 6, 12, 12);
      ctx.fill();
      ctx.stroke();
    }
  }
}
