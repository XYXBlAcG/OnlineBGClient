import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type { Action, Candidate, CheckersView } from "../../domain/types";
import { checkersCellPoint, checkersTargetCells } from "../../domain/checkers";
import type { GameSnapshot } from "../OriginalGame";
import { AvatarSurface, type AvatarSurfaceProps } from "../AvatarSurface";
import {
  convexHull,
  createCamera25D,
  expandConvexPolygon,
  planeSquash,
  projectPoint,
  projectedPointPath,
  rotatePoint,
  roundedPolygonPath,
} from "../board25d/projection";
import { CheckersSpecialPanel } from "./CheckersSpecialPanel";
import "./checkers-25d.css";

interface PlayerPalette {
  base: string;
  light: string;
  dark: string;
  side: string;
}

const palettes: PlayerPalette[] = [
  {
    base: "rgb(224 72 60)",
    light: "rgb(255 178 150)",
    dark: "rgb(120 26 24)",
    side: "rgb(92 22 20)",
  },
  {
    base: "rgb(48 112 226)",
    light: "rgb(164 210 255)",
    dark: "rgb(18 48 122)",
    side: "rgb(15 38 92)",
  },
  {
    base: "rgb(222 156 34)",
    light: "rgb(255 232 152)",
    dark: "rgb(122 74 10)",
    side: "rgb(96 58 8)",
  },
  {
    base: "rgb(36 158 92)",
    light: "rgb(154 240 184)",
    dark: "rgb(10 76 42)",
    side: "rgb(8 58 32)",
  },
  {
    base: "rgb(128 76 216)",
    light: "rgb(214 188 255)",
    dark: "rgb(54 26 114)",
    side: "rgb(42 20 88)",
  },
  {
    base: "rgb(232 114 42)",
    light: "rgb(255 200 140)",
    dark: "rgb(128 50 12)",
    side: "rgb(100 40 10)",
  },
];

const CENTER_X = 1200;
const CENTER_Y = 692.82;
const camera = createCamera25D({
  tiltDeg: 46,
  distance: 1400,
  scale: 1.04,
  cx: 0,
  cy: 46,
});
const squash = planeSquash(camera);
const VIEW_BOX = "-880 -480 1760 1440";

const cellBoardPoints = Array.from({ length: 121 }, (_, cell) => {
  const [x, y] = checkersCellPoint(cell);
  return [x - CENTER_X, y - CENTER_Y] as [number, number];
});

const baseHull = convexHull(cellBoardPoints);
const slabPolygon = expandConvexPolygon(baseHull, 64);
const innerPolygon = expandConvexPolygon(baseHull, 18);
const campPolygons = Array.from({ length: 6 }, (_, camp) =>
  expandConvexPolygon(
    convexHull(cellBoardPoints.slice(camp * 10, camp * 10 + 10)),
    28,
  ),
);

const campOfCell = (cell: number) => Math.floor(cell / 10);

function rotateCellPoints(rotation: number) {
  return cellBoardPoints.map(([u, v]) => rotatePoint(u, v, 0, 0, rotation));
}

function perspectiveRotation(view: CheckersView, perspective: number) {
  const pos = view.pos[perspective] ?? view.pos[0] ?? 0;
  return (((60 * (3 - pos)) % 360) + 360) % 360;
}

function routePath(
  pointAt: (cell: number) => { x: number; y: number },
  route: number[],
  liftScale = 1,
) {
  if (!route.length) return "";
  const points = route.map((cell) => pointAt(cell));
  let path = `M${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
  for (let index = 1; index < points.length; index++) {
    const previous = points[index - 1];
    const point = points[index];
    const distance = Math.hypot(point.x - previous.x, point.y - previous.y);
    const midX = (previous.x + point.x) / 2;
    const midY = (previous.y + point.y) / 2;
    const lift = (18 + distance * 0.28) * liftScale;
    path += ` Q${midX.toFixed(2)} ${(midY - lift).toFixed(2)} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`;
  }
  return path;
}

interface MoveCandidate {
  candidate: Candidate;
  route: number[];
  key: string;
}

export function CheckersTable({
  snapshot,
  view,
  act,
  replay,
  pending,
  animationActive = true,
  animationRate = 1,
  avatar,
  onReplay,
}: {
  snapshot: GameSnapshot;
  view: CheckersView;
  act: (action: Action) => void;
  replay: boolean;
  pending: boolean;
  animationActive?: boolean;
  animationRate?: number;
  avatar: Omit<AvatarSurfaceProps, "index">;
  onReplay?: () => void;
}) {
  const actor = snapshot.actor;
  const players = view.playerPieces.length;
  const isTurn = actor >= 0 && !view.finish && view.waitFor === actor;
  const interactive =
    isTurn && !replay && !pending && view.special?.winner == null;
  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [hoveredRoute, setHoveredRoute] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [moveAnim, setMoveAnim] = useState<{
    key: string;
    playerId: number;
    pieceIndex: number;
    route: number[];
    duration: number;
  } | null>(null);
  const perspective = actor >= 0 ? actor : Math.max(0, view.waitFor);
  const rotation = perspectiveRotation(view, perspective);

  const moveCandidates = useMemo<MoveCandidate[]>(
    () =>
      (snapshot.candidates ?? [])
        .filter(
          (candidate): candidate is Candidate & {
            action: Extract<Action, { type: "tq-move" }>;
          } => candidate.action.type === "tq-move",
        )
        .map((candidate) => ({
          candidate,
          route: candidate.action.route,
          key: candidate.action.route.join("-"),
        })),
    [snapshot.candidates],
  );
  const routesByStart = useMemo(() => {
    const map = new Map<number, MoveCandidate[]>();
    for (const item of moveCandidates) {
      const start = item.route[0];
      if (start == null) continue;
      const list = map.get(start) ?? [];
      list.push(item);
      map.set(start, list);
    }
    return map;
  }, [moveCandidates]);
  const selectedRoutes =
    selectedCell != null ? (routesByStart.get(selectedCell) ?? []) : [];
  const landingRoutes = useMemo(() => {
    const map = new Map<number, MoveCandidate>();
    for (const item of selectedRoutes) {
      const end = item.route.at(-1);
      if (end != null && !map.has(end)) map.set(end, item);
    }
    return [...map.entries()];
  }, [selectedRoutes]);
  const activeRouteKey =
    hoveredRoute ??
    (landingRoutes.length === 1 ? landingRoutes[0][1].key : null);

  const geometry = useMemo(() => {
    const rotated = rotateCellPoints(rotation);
    const projected = rotated.map(([u, v]) => ({
      ...projectPoint(camera, u, v, 0),
      u,
      v,
    }));
    const slab = roundedPolygonPath(camera, slabPolygon.map(([u, v]) => rotatePoint(u, v, 0, 0, rotation)), 96);
    const inner = roundedPolygonPath(camera, innerPolygon.map(([u, v]) => rotatePoint(u, v, 0, 0, rotation)), 74);
    const camps = campPolygons.map((polygon) =>
      roundedPolygonPath(
        camera,
        polygon.map(([u, v]) => rotatePoint(u, v, 0, 0, rotation)),
        34,
      ),
    );
    return { rotated, projected, slab, inner, camps };
  }, [rotation]);

  const targetOwner = useMemo(() => {
    const owners = new Map<number, number>();
    for (let player = 0; player < players; player++) {
      const targets = checkersTargetCells(view, player);
      const camp = targets[0] != null ? campOfCell(targets[0]) : -1;
      if (camp >= 0) owners.set(camp, player);
    }
    return owners;
  }, [view, players]);

  useEffect(() => {
    setSelectedCell(null);
    setHoveredRoute(null);
    setNotice("");
  }, [snapshot.version, view.waitFor, view.finish, rotation]);

  const previousView = useRef<{ key: string; view: CheckersView }>();
  useEffect(() => {
    const key = `${snapshot.room}:${snapshot.playId ?? ""}:${snapshot.actor}`;
    const previous = previousView.current;
    previousView.current = { key, view };
    if (!previous || previous.key !== key) return;
    if (
      !animationActive ||
      replay ||
      snapshot.paused ||
      view.finish ||
      !view.lastOp?.route ||
      view.lastOp.route.length < 2
    )
      return;
    const { playerId, route } = view.lastOp;
    const before = previous.view.playerPieces[playerId] ?? [];
    const after = view.playerPieces[playerId] ?? [];
    let pieceIndex = -1;
    for (let index = 0; index < after.length; index++) {
      if (before[index] === route[0] && after[index] === route.at(-1)) {
        pieceIndex = index;
        break;
      }
    }
    if (pieceIndex < 0) return;
    const duration =
      Math.max(360, (route.length - 1) * 320) /
      Math.max(0.25, Math.min(4, animationRate));
    const animKey = `${snapshot.version}:${playerId}:${pieceIndex}:${route.join("-")}`;
    setMoveAnim({
      key: animKey,
      playerId,
      pieceIndex,
      route,
      duration,
    });
    const timer = window.setTimeout(
      () =>
        setMoveAnim((current) =>
          current?.key === animKey ? null : current,
        ),
      duration + 90,
    );
    return () => window.clearTimeout(timer);
  }, [
    view,
    snapshot.version,
    snapshot.room,
    snapshot.playId,
    snapshot.actor,
    snapshot.paused,
    replay,
    animationActive,
    animationRate,
  ]);

  const pieces = useMemo(() => {
    const result: {
      player: number;
      pieceIndex: number;
      cell: number;
      stackIndex: number;
    }[] = [];
    const occupants = new Map<number, number>();
    for (let player = 0; player < players; player++) {
      for (
        let pieceIndex = 0;
        pieceIndex < view.playerPieces[player].length;
        pieceIndex++
      ) {
        const cell = view.playerPieces[player][pieceIndex];
        const stackIndex = occupants.get(cell) ?? 0;
        occupants.set(cell, stackIndex + 1);
        result.push({ player, pieceIndex, cell, stackIndex });
      }
    }
    return result.sort((a, b) => {
      const pa = geometry.projected[a.cell];
      const pb = geometry.projected[b.cell];
      return pa.y - pb.y || a.stackIndex - b.stackIndex;
    });
  }, [view.playerPieces, players, geometry.projected]);

  const send = (candidate: MoveCandidate) => {
    if (!interactive) return;
    act(candidate.candidate.action);
    setSelectedCell(null);
    setHoveredRoute(null);
  };

  const choosePiece = (cell: number) => {
    if (!interactive) return;
    if (selectedCell === cell) {
      setSelectedCell(null);
      setHoveredRoute(null);
      setNotice("");
      return;
    }
    if (routesByStart.has(cell)) {
      setSelectedCell(cell);
      setHoveredRoute(null);
      setNotice("");
    } else if ((view.playerPieces[actor] ?? []).includes(cell)) {
      setSelectedCell(null);
      setNotice("这枚棋子暂时没有可走的路线");
    }
  };

  const keyActivate = (
    event: ReactKeyboardEvent<SVGGElement>,
    action: () => void,
  ) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      action();
    }
  };

  const turnPlayer = view.waitFor;
  const turnName =
    snapshot.seats[turnPlayer]?.name ?? `玩家${turnPlayer + 1}`;
  const winners = view.winnerId.map(
    (id) => snapshot.seats[id]?.name ?? `玩家${id + 1}`,
  );
  const hint = view.finish
    ? winners.length
      ? `${winners.join("、")} 获胜`
      : "本局结束"
    : selectedCell != null
      ? landingRoutes.length
        ? "选择落点；悬停或聚焦可查看跳子路线"
        : "这枚棋子没有可用路线"
      : isTurn
        ? moveCandidates.length
          ? "轮到你：选择一枚发光的棋子"
          : "轮到你，但当前没有合法移动"
        : actor < 0 || replay
          ? `等待 ${turnName} 行动…`
          : `等待 ${turnName} 行动…`;

  return (
    <div
      className="checkers-25d"
      data-turn={isTurn ? "self" : "other"}
      data-finished={view.finish ? "true" : undefined}
      data-mode={view.special ? "siege" : "classic"}
    >
      {view.finish && winners.length > 0 && (
        <span className="sr-only" role="status">
          对局胜利：{winners.join("、")} 获得第一名
        </span>
      )}
      <svg
        className="tq-board-svg"
        viewBox={VIEW_BOX}
        role="img"
        aria-label={`跳棋棋盘，第 ${view.round} 回合`}
      >
        <defs>
          <radialGradient id="tqShadow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgb(0 0 0)" stopOpacity="0.5" />
            <stop offset="68%" stopColor="rgb(0 0 0)" stopOpacity="0.26" />
            <stop offset="100%" stopColor="rgb(0 0 0)" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="tqBoard" x1="12%" y1="0%" x2="82%" y2="100%">
            <stop offset="0%" stopColor="rgb(132 82 48)" />
            <stop offset="46%" stopColor="rgb(94 54 31)" />
            <stop offset="100%" stopColor="rgb(61 33 19)" />
          </linearGradient>
          <linearGradient id="tqSide" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgb(54 30 17)" />
            <stop offset="100%" stopColor="rgb(26 14 8)" />
          </linearGradient>
          <radialGradient id="tqSheen" cx="32%" cy="22%" r="78%">
            <stop offset="0%" stopColor="rgb(255 226 178)" stopOpacity="0.2" />
            <stop offset="52%" stopColor="rgb(255 206 144)" stopOpacity="0.05" />
            <stop offset="100%" stopColor="rgb(0 0 0)" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="tqSocket" cx="50%" cy="46%" r="58%">
            <stop offset="0%" stopColor="rgb(32 17 9)" />
            <stop offset="72%" stopColor="rgb(55 31 17)" />
            <stop offset="100%" stopColor="rgb(92 55 31)" />
          </radialGradient>
          <radialGradient id="tqPieceShadow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgb(10 4 2)" stopOpacity="0.5" />
            <stop offset="100%" stopColor="rgb(10 4 2)" stopOpacity="0" />
          </radialGradient>
          {palettes.map((palette, index) => (
            <g key={index}>
              <radialGradient
                id={`tqMarble-${index}`}
                cx="34%"
                cy="26%"
                r="78%"
              >
                <stop offset="0%" stopColor={palette.light} />
                <stop offset="42%" stopColor={palette.base} />
                <stop offset="100%" stopColor={palette.dark} />
              </radialGradient>
              <linearGradient
                id={`tqMarbleSide-${index}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="0%"
              >
                <stop offset="0%" stopColor={palette.dark} />
                <stop offset="36%" stopColor={palette.base} />
                <stop offset="100%" stopColor={palette.side} />
              </linearGradient>
            </g>
          ))}
          <clipPath id="tqSlabClip">
            <path d={geometry.slab} />
          </clipPath>
        </defs>

        <ellipse
          className="tq-board-shadow"
          cx="0"
          cy="640"
          rx="820"
          ry="360"
          fill="url(#tqShadow)"
        />

        <g className="tq-slab">
          <path
            d={geometry.slab}
            transform="translate(0 30)"
            fill="url(#tqSide)"
          />
          <path
            d={geometry.slab}
            transform="translate(0 16)"
            fill="rgb(38 20 10)"
            opacity="0.75"
          />
          <path d={geometry.slab} fill="url(#tqBoard)" />
          <g clipPath="url(#tqSlabClip)">
            <image
              href="/art/table/wood-grain.webp"
              x="-920"
              y="-520"
              width="1840"
              height="1480"
              preserveAspectRatio="none"
              opacity="0.34"
            />
            <ellipse cx="0" cy="170" rx="760" ry="500" fill="url(#tqSheen)" />
            <path
              d={geometry.inner}
              fill="none"
              stroke="rgb(255 222 172 / 22%)"
              strokeWidth="2.4"
            />
          </g>
          <path
            d={geometry.slab}
            fill="none"
            stroke="rgb(255 228 182 / 34%)"
            strokeWidth="2.6"
          />
          <path
            d={geometry.slab}
            transform="translate(0 30)"
            fill="none"
            stroke="rgb(14 7 3 / 55%)"
            strokeWidth="3"
          />
        </g>

        <g className="tq-camp-plates">
          {campPolygons.map((_, camp) => {
            const owner = targetOwner.get(camp);
            const palette = owner != null ? palettes[owner] : null;
            return (
              <path
                key={camp}
                d={geometry.camps[camp]}
                fill={palette ? palette.base : "rgb(255 236 204)"}
                fillOpacity={palette ? 0.22 : 0.035}
                stroke={palette ? palette.light : "rgb(255 232 196)"}
                strokeOpacity={palette ? 0.48 : 0.1}
                strokeWidth="1.8"
              />
            );
          })}
        </g>

        <g className="tq-cells">
          {geometry.projected.map((point, cell) => {
            const owner = targetOwner.get(campOfCell(cell));
            const palette = owner != null ? palettes[owner] : null;
            const rx = 45 * point.scale;
            const ry = rx * squash;
            return (
              <g key={cell}>
                <ellipse
                  cx={point.x}
                  cy={point.y}
                  rx={rx}
                  ry={ry}
                  fill="url(#tqSocket)"
                  stroke={palette ? palette.light : "rgb(255 230 190 / 26%)"}
                  strokeOpacity={palette ? 0.76 : 0.26}
                  strokeWidth={(palette ? 2.7 : 2.2) * point.scale}
                  data-guide-target="tq.cell"
                  data-guide-id={cell}
                />
                <ellipse
                  cx={point.x}
                  cy={point.y + 2.5 * point.scale}
                  rx={33 * point.scale}
                  ry={33 * point.scale * squash}
                  fill="none"
                  stroke={palette ? palette.light : "rgb(255 230 190)"}
                  strokeOpacity={palette ? 0.22 : 0.09}
                  strokeWidth={1.2 * point.scale}
                />
                {palette && !view.playerPieces.some((list) => list.includes(cell)) && (
                  <ellipse
                    cx={point.x}
                    cy={point.y}
                    rx={7 * point.scale}
                    ry={7 * point.scale * squash}
                    fill={palette.light}
                    fillOpacity="0.3"
                  />
                )}
              </g>
            );
          })}
        </g>

        {view.lastOp?.route && view.lastOp.route.length > 1 && (
          <g className="tq-last-route" aria-hidden="true">
            <path
              d={routePath((cell) => geometry.projected[cell], view.lastOp.route, 0.86)}
              fill="none"
              stroke="rgb(255 238 204 / 34%)"
              strokeWidth="4.6"
              strokeLinecap="round"
              strokeDasharray="10 10"
            />
            <circle
              cx={geometry.projected[view.lastOp.route.at(-1)!].x}
              cy={geometry.projected[view.lastOp.route.at(-1)!].y}
              r={11 * geometry.projected[view.lastOp.route.at(-1)!].scale}
              fill="rgb(255 244 218 / 62%)"
            />
          </g>
        )}

        <g className="tq-pieces">
          {pieces.map(({ player, pieceIndex, cell, stackIndex }) => {
            const hidden =
              moveAnim?.playerId === player &&
              moveAnim.pieceIndex === pieceIndex;
            if (hidden) return null;
            const palette = palettes[player % palettes.length];
            const isOwn = player === actor;
            const movable =
              interactive &&
              isOwn &&
              routesByStart.has(cell) &&
              view.playerPieces[player].filter((c) => c === cell).length === 1;
            const selected = selectedCell === cell;
            const top = projectPoint(
              camera,
              geometry.rotated[cell][0],
              geometry.rotated[cell][1],
              14 + stackIndex * 8,
            );
            const bottom = projectPoint(
              camera,
              geometry.rotated[cell][0],
              geometry.rotated[cell][1],
              0,
            );
            const rx = 38 * top.scale;
            const ry = rx * squash;
            const rxBottom = 35 * bottom.scale;
            const ryBottom = rxBottom * squash;
            const lift = bottom.y - top.y;
            const seat = snapshot.seats[player];
            const title = `${seat?.name ?? `玩家${player + 1}`}的棋子`;
            return (
              <g
                key={`${player}-${pieceIndex}`}
                className={`tq-piece${movable ? " is-movable" : ""}${selected ? " is-selected" : ""}`}
                data-guide-target="tq.piece"
                data-guide-id={cell}
                data-guide-player={player}
                data-motion-key={`tq-piece-${player}-${pieceIndex}`}
                role={interactive && isOwn ? "button" : undefined}
                tabIndex={interactive && isOwn ? 0 : undefined}
                aria-label={`${title}，${movable ? "可以移动" : "不可移动"}${selected ? "，已选中" : ""}`}
                aria-pressed={selected || undefined}
                onClick={() => choosePiece(cell)}
                onKeyDown={(event) =>
                  keyActivate(event, () => choosePiece(cell))
                }
              >
                <ellipse
                  cx={bottom.x + 2}
                  cy={bottom.y + 4}
                  rx={rxBottom * 1.18}
                  ry={ryBottom * 1.14}
                  fill="url(#tqPieceShadow)"
                />
                {movable && (
                  <ellipse
                    cx={bottom.x}
                    cy={bottom.y}
                    rx={rxBottom * 1.36}
                    ry={ryBottom * 1.36}
                    fill="none"
                    stroke={palette.light}
                    strokeWidth="2.6"
                    strokeDasharray="7 6"
                    className="tq-piece-halo"
                  />
                )}
                {selected && (
                  <ellipse
                    cx={bottom.x}
                    cy={bottom.y}
                    rx={rxBottom * 1.42}
                    ry={ryBottom * 1.42}
                    fill="none"
                    stroke="rgb(255 232 168)"
                    strokeWidth="3.4"
                    className="tq-piece-halo is-selected"
                  />
                )}
                <g
                  className="tq-marble"
                  transform={`translate(${top.x.toFixed(2)} ${top.y.toFixed(2)})`}
                >
                  <ellipse
                    cx={bottom.x - top.x}
                    cy={lift}
                    rx={rxBottom}
                    ry={ryBottom}
                    fill={palette.dark}
                  />
                  <path
                    d={`M${-rx} 0 L${(bottom.x - top.x - rxBottom).toFixed(2)} ${lift.toFixed(2)} L${(bottom.x - top.x + rxBottom).toFixed(2)} ${lift.toFixed(2)} L${rx} 0 Z`}
                    fill={`url(#tqMarbleSide-${player % palettes.length})`}
                  />
                  <ellipse
                    cx="0"
                    cy="0"
                    rx={rx}
                    ry={ry}
                    fill={`url(#tqMarble-${player % palettes.length})`}
                    stroke={palette.dark}
                    strokeOpacity="0.45"
                    strokeWidth="1.2"
                  />
                  <ellipse
                    cx="0"
                    cy="0"
                    rx={rx * 0.64}
                    ry={ry * 0.64}
                    fill="none"
                    stroke="rgb(255 255 255)"
                    strokeOpacity="0.2"
                    strokeWidth="1.3"
                  />
                  <ellipse
                    cx={-rx * 0.28}
                    cy={-ry * 0.36}
                    rx={rx * 0.3}
                    ry={ry * 0.19}
                    fill="rgb(255 255 255)"
                    fillOpacity="0.54"
                    transform="rotate(-24)"
                  />
                  <circle
                    cx={rx * 0.25}
                    cy={ry * 0.36}
                    r={2.1}
                    fill="rgb(255 255 255)"
                    fillOpacity="0.34"
                  />
                </g>
              </g>
            );
          })}
        </g>

        {selectedCell != null && (
          <g className="tq-preview-routes" aria-hidden="true">
            {landingRoutes.map(([, item]) => {
              const active = item.key === activeRouteKey;
              return (
                <g key={item.key} className={active ? "is-active" : "is-ghost"}>
                  <path
                    d={routePath((cell) => geometry.projected[cell], item.route, 1)}
                    fill="none"
                    stroke="rgb(255 246 220)"
                    strokeOpacity={active ? 0.34 : 0.1}
                    strokeWidth={active ? 10 : 4.6}
                    strokeLinecap="round"
                  />
                  <path
                    d={routePath((cell) => geometry.projected[cell], item.route, 1)}
                    fill="none"
                    stroke="rgb(255 240 194)"
                    strokeOpacity={active ? 0.98 : 0.42}
                    strokeWidth={active ? 4.2 : 2.2}
                    strokeLinecap="round"
                    strokeDasharray={active ? "10 9" : "6 10"}
                    className="tq-route-line"
                    data-guide-target={active ? "tq.route" : undefined}
                  />
                  {item.route.slice(1, -1).map((cell) => {
                    const point = geometry.projected[cell];
                    return (
                      <g key={cell}>
                        <circle
                          cx={point.x}
                          cy={point.y - 18}
                          r={7 * point.scale}
                          fill="rgb(255 248 226)"
                          fillOpacity={active ? 0.96 : 0.5}
                        />
                        <text
                          x={point.x}
                          y={point.y - 14.6}
                          textAnchor="middle"
                          fontSize={10 * point.scale}
                          fontWeight="800"
                          fill="rgb(64 36 16)"
                        >
                          {item.route.indexOf(cell)}
                        </text>
                      </g>
                    );
                  })}
                </g>
              );
            })}
          </g>
        )}

        {selectedCell != null && (
          <g className="tq-landings">
            {landingRoutes.map(([end, item]) => {
              const point = geometry.projected[end];
              const palette = palettes[actor % palettes.length] ?? palettes[0];
              const rx = 50 * point.scale;
              const ry = rx * squash;
              const active = item.key === activeRouteKey;
              return (
                <g
                  key={end}
                  className={`tq-landing${active ? " is-active" : ""}`}
                  data-guide-target="tq.landing"
                  data-guide-id={end}
                  role="button"
                  tabIndex={0}
                  aria-label={`移动到 ${end} 号位，${item.route.length > 2 ? "连续跳跃" : "移动一步"}`}
                  onClick={() => send(item)}
                  onMouseEnter={() => setHoveredRoute(item.key)}
                  onMouseLeave={() =>
                    setHoveredRoute((value) =>
                      value === item.key ? null : value,
                    )
                  }
                  onFocus={() => setHoveredRoute(item.key)}
                  onBlur={() =>
                    setHoveredRoute((value) =>
                      value === item.key ? null : value,
                    )
                  }
                  onKeyDown={(event) => keyActivate(event, () => send(item))}
                >
                  <ellipse
                    cx={point.x}
                    cy={point.y}
                    rx={rx}
                    ry={ry}
                    fill={palette.base}
                    fillOpacity={active ? 0.26 : 0.14}
                    stroke={palette.light}
                    strokeOpacity={active ? 0.95 : 0.62}
                    strokeWidth={active ? 4 : 2.8}
                    strokeDasharray="9 7"
                    className="tq-landing-ring"
                  />
                  <ellipse
                    cx={point.x}
                    cy={point.y}
                    rx={rx * 0.18}
                    ry={ry * 0.18}
                    fill={palette.light}
                    fillOpacity={active ? 1 : 0.82}
                  />
                  {item.route.length > 2 && (
                    <text
                      x={point.x}
                      y={point.y + 4.5 * point.scale}
                      textAnchor="middle"
                      fontSize={16 * point.scale}
                      fontWeight="800"
                      fill="rgb(54 30 16)"
                    >
                      跳
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        )}

        {moveAnim &&
          (() => {
            const palette =
              palettes[moveAnim.playerId % palettes.length] ?? palettes[0];
            const route = moveAnim.route;
            const tops = route.map((cell) => {
              const [u, v] = geometry.rotated[cell];
              return {
                top: projectPoint(camera, u, v, 16),
                base: projectPoint(camera, u, v, 0),
                u,
                v,
              };
            });
            const hopPath = routePath(
              (cell) => {
                const [u, v] = geometry.rotated[cell];
                return projectPoint(camera, u, v, 16);
              },
              route,
              1.15,
            );
            const shadowPath = projectedPointPath(
              camera,
              tops.map(({ u, v }) => [u, v] as [number, number]),
              0,
            );
            const rx = 38;
            const ry = rx * squash;
            const lift = 38 * Math.sin(camera.tilt);
            return (
              <g className="tq-anim-ghost" aria-hidden="true">
                <ellipse
                  rx={rx * 1.16}
                  ry={ry * 1.12}
                  fill="url(#tqPieceShadow)"
                >
                  <animateMotion
                    path={shadowPath}
                    dur={`${moveAnim.duration}ms`}
                    fill="freeze"
                  />
                </ellipse>
                <g>
                  <animateMotion
                    path={hopPath}
                    dur={`${moveAnim.duration}ms`}
                    fill="freeze"
                  />
                  <ellipse
                    cx="0"
                    cy={lift}
                    rx={rx}
                    ry={ry}
                    fill={palette.dark}
                  />
                  <path
                    d={`M${-rx} 0 L${-rx} ${lift} L${rx} ${lift} L${rx} 0 Z`}
                    fill={`url(#tqMarbleSide-${moveAnim.playerId % palettes.length})`}
                  />
                  <ellipse
                    cx="0"
                    cy="0"
                    rx={rx}
                    ry={ry}
                    fill={`url(#tqMarble-${moveAnim.playerId % palettes.length})`}
                    stroke={palette.dark}
                    strokeOpacity="0.45"
                    strokeWidth="1.2"
                  />
                  <ellipse
                    cx={-rx * 0.28}
                    cy={-ry * 0.36}
                    rx={rx * 0.3}
                    ry={ry * 0.19}
                    fill="rgb(255 255 255)"
                    fillOpacity="0.54"
                    transform="rotate(-24)"
                  />
                </g>
              </g>
            );
          })()}
      </svg>


      <aside className="tq-side">
        <div className="tq-side-heading">
          <div>
            <span className="tq-round">
              {view.special ? "据点攻防" : "经典对局"} · 第 {view.round} 回合
            </span>
            <strong>
              {view.finish
                ? view.winnerId.length
                  ? `${winners.join("、")} 获胜`
                  : "对局结束"
                : isTurn
                  ? "轮到你行动"
                  : `等待 ${turnName}`}
            </strong>
          </div>
          <span
            className="tq-turn-dot"
            style={{
              background:
                palettes[(isTurn ? actor : turnPlayer) % palettes.length]
                  ?.base ?? "rgb(240 190 96)",
            }}
            aria-hidden="true"
          />
        </div>

        <ul className="tq-players" aria-label="玩家">
          {view.playerPieces.map((piecesOfPlayer, player) => {
            const palette = palettes[player % palettes.length];
            const seat = snapshot.seats[player];
            const targets = checkersTargetCells(view, player);
            const settled = piecesOfPlayer.filter((cell) =>
              targets.includes(cell),
            ).length;
            const winnerRank = view.winnerId.indexOf(player);
            const total = piecesOfPlayer.length || 1;
            return (
              <li
                key={player}
                className={`tq-player${!view.finish && view.waitFor === player ? " is-turn" : ""}${player === actor ? " is-self" : ""}`}
              >
                <AvatarSurface
                  {...avatar}
                  index={player}
                  showName={false}
                  isTurn={!view.finish && view.waitFor === player}
                />
                <div className="tq-player-copy">
                  <strong>
                    {seat?.name ?? `玩家${player + 1}`}
                    {player === actor && !replay ? "（你）" : ""}
                  </strong>
                  <span>
                    {winnerRank >= 0
                      ? `第 ${winnerRank + 1} 名 · ${view.winnerRound[winnerRank]} 步`
                      : `${settled}/${total} 归位`}
                  </span>
                  <i aria-hidden="true">
                    <b
                      style={{
                        width: `${Math.round((settled / total) * 100)}%`,
                        background: palette.light,
                      }}
                    />
                  </i>
                </div>
                <span
                  className="tq-player-swatch"
                  style={{
                    background: `linear-gradient(155deg, ${palette.light}, ${palette.base} 55%, ${palette.dark})`,
                  }}
                  aria-hidden="true"
                />
              </li>
            );
          })}
        </ul>

        {view.special && <CheckersSpecialPanel view={view} />}

        <div className="tq-hint" role="status" aria-live="polite">
          <span aria-hidden="true" className="tq-hint-mark" />
          <p>{notice || hint}</p>
        </div>

        {selectedCell != null && (
          <button
            type="button"
            className="tq-cancel"
            onClick={() => {
              setSelectedCell(null);
              setHoveredRoute(null);
            }}
          >
            取消选择
          </button>
        )}
        {view.finish && onReplay && (
          <button type="button" className="tq-cancel" onClick={onReplay}>
            审核 AI 决策
          </button>
        )}
      </aside>
    </div>
  );
}
