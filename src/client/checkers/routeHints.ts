import { checkersCellPoint } from "../../domain/checkers";

export type CheckersRouteKind = "move" | "jump" | "chain";

export interface CheckersRouteSummary {
  route: number[];
  from: number;
  to: number;
  steps: number;
  hops: number;
  kind: CheckersRouteKind;
}

// checkersCellPoint 返回的坐标中，相邻格距离为 100，隔一格跳跃为 200。
const CHECKERS_ADJACENT_DISTANCE = 100;
const CHECKERS_JUMP_THRESHOLD = CHECKERS_ADJACENT_DISTANCE * 1.5;

function cellDistance(from: number, to: number): number {
  const [fx, fy] = checkersCellPoint(from);
  const [tx, ty] = checkersCellPoint(to);
  return Math.hypot(tx - fx, ty - fy);
}

export function isCheckersJump(from: number, to: number): boolean {
  return cellDistance(from, to) > CHECKERS_JUMP_THRESHOLD;
}

export function summarizeCheckersRoute(
  route: readonly number[],
): CheckersRouteSummary | null {
  if (route.length < 2) return null;
  const cells = [...route];
  let hops = 0;
  for (let index = 1; index < cells.length; index += 1) {
    if (isCheckersJump(cells[index - 1], cells[index])) hops += 1;
  }
  const steps = cells.length - 1;
  const kind: CheckersRouteKind =
    hops === 0 ? "move" : steps === 1 ? "jump" : "chain";
  return {
    route: cells,
    from: cells[0],
    to: cells[cells.length - 1],
    steps,
    hops,
    kind,
  };
}

export function checkersRouteTypeLabel(summary: CheckersRouteSummary): string {
  const label =
    summary.kind === "move"
      ? "移动"
      : summary.kind === "jump"
        ? "跳跃"
        : "连续跳跃";
  return `${label} ${summary.steps} 步`;
}

export function checkersRouteTypeShort(summary: CheckersRouteSummary): string {
  const label =
    summary.kind === "move" ? "移动" : summary.kind === "jump" ? "跳跃" : "连跳";
  return `${label} ${summary.steps} 步`;
}

export function checkersRouteTargetTitle(
  summary: CheckersRouteSummary,
): string {
  return `${summary.kind === "move" ? "移动到" : "跳到"} ${summary.to} 号位`;
}

export function checkersRouteLandingLabel(
  summary: CheckersRouteSummary,
): string {
  return `${checkersRouteTargetTitle(summary)}（${checkersRouteTypeLabel(summary)}）`;
}

export function checkersRouteOptionLabel(
  summary: CheckersRouteSummary,
): string {
  const verb = summary.kind === "move" ? "移动到" : "跳到";
  return `从 ${summary.from} 号位${verb} ${summary.to} 号位，${checkersRouteTypeLabel(summary)}`;
}

export function checkersLastOpVisual(
  summary: CheckersRouteSummary,
  playerName: string,
): string {
  return `${playerName} ${summary.from} → ${summary.to}`;
}

export function checkersLastOpSentence(
  summary: CheckersRouteSummary,
  playerName: string,
): string {
  const verb = summary.kind === "move" ? "移动到" : "跳到";
  return `上一手：${playerName} 从 ${summary.from} 号位${verb} ${summary.to} 号位，${checkersRouteTypeLabel(summary)}`;
}
