import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type { Action, Candidate, FlightView, FlightWeather } from "../../domain/types";
import {
  flightMovePreviews,
  flightPlaneColorIndex,
  flightPlayerColorIndex,
  flightBoardPoint,
  flightWeatherEffect,
  type FlightMovePreview,
} from "../../domain/flight";
import type { GameSnapshot } from "../OriginalGame";
import { AvatarSurface, type AvatarSurfaceProps } from "../AvatarSurface";
import { usePresentation } from "../motion";
import {
  createCamera25D,
  planeSquash,
  projectPoint,
  projectedPointPath,
  roundedRectPath,
} from "../board25d/projection";
import { FlightSpecialPanel } from "./FlightSpecialPanel";
import "./flight.css";
import "./flight-25d.css";

interface FlightPalette {
  name: string;
  base: string;
  light: string;
  dark: string;
  side: string;
  cream: string;
}

const palettes: FlightPalette[] = [
  {
    name: "蓝",
    base: "rgb(38 132 226)",
    light: "rgb(158 218 255)",
    dark: "rgb(13 64 140)",
    side: "rgb(8 42 98)",
    cream: "rgb(236 248 255)",
  },
  {
    name: "绿",
    base: "rgb(40 158 96)",
    light: "rgb(166 240 192)",
    dark: "rgb(12 78 44)",
    side: "rgb(8 56 30)",
    cream: "rgb(236 255 240)",
  },
  {
    name: "红",
    base: "rgb(226 74 64)",
    light: "rgb(255 182 158)",
    dark: "rgb(124 28 28)",
    side: "rgb(90 18 20)",
    cream: "rgb(255 240 232)",
  },
  {
    name: "黄",
    base: "rgb(236 184 42)",
    light: "rgb(255 236 160)",
    dark: "rgb(136 86 10)",
    side: "rgb(100 62 8)",
    cream: "rgb(255 250 228)",
  },
];

const camera = createCamera25D({
  tiltDeg: 44,
  distance: 1700,
  scale: 0.95,
  cx: 0,
  cy: -2,
});
const squash = planeSquash(camera);
const TILE_THICKNESS = 2.6;
const PLANE_LIFT = 4.4;
const VIEW_BOX = "-88,-92,176,184";
const colorDirections: [number, number][] = [
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 0],
];

const boardPoint = (color: number, position: number) =>
  flightBoardPoint(color * 4, position, 4);

const startPoints = [0, 1, 2, 3].map((color) =>
  boardPoint(color, 1).map((value) => Math.round(value * 10) / 10).join(","),
);

interface RingTile {
  u: number;
  v: number;
  startColor: number | null;
  jump: boolean;
}

const ringTiles: RingTile[] = (() => {
  const map = new Map<
    string,
    { u: number; v: number; startColor: number | null; jump: boolean }
  >();
  for (let color = 0; color < 4; color++) {
    for (let position = 1; position <= 51; position++) {
      const [u, v] = boardPoint(color, position);
      const key = `${Math.round(u * 10)}:${Math.round(v * 10)}`;
      const startKey = startPoints[color];
      const existing = map.get(key) ?? {
        u,
        v,
        startColor: null,
        jump: false,
      };
      if (`${Math.round(u * 10) / 10},${Math.round(v * 10) / 10}` === startKey)
        existing.startColor = color;
      if (position < 48 && position % 4 === 3) existing.jump = true;
      map.set(key, existing);
    }
  }
  return [...map.values()].sort((a, b) => a.v - b.v || a.u - b.u);
})();

const laneTiles = [0, 1, 2, 3].flatMap((color) =>
  Array.from({ length: 6 }, (_, index) => {
    const position = 52 + index;
    const [u, v] = boardPoint(color, position);
    const nextPosition = position + 1;
    const [nu, nv] =
      nextPosition <= 57
        ? boardPoint(color, nextPosition)
        : [0, 0];
    return { color, position, u, v, nu, nv };
  }),
);

const baseCenters: [number, number][] = [
  [-68, 68],
  [-68, -68],
  [68, -68],
  [68, 68],
];

const baseSlots = Array.from({ length: 4 }, (_, color) =>
  Array.from({ length: 4 }, (_, slot) =>
    flightBoardPoint(color * 4 + slot, 0, 4),
  ),
);

function finishPoint(plane: number, playerCount: number): [number, number] {
  const color = flightPlaneColorIndex(plane, playerCount);
  const slot = plane % 4;
  const [dx, dy] = colorDirections[color];
  const [px, py] = [-dy, dx];
  const radial = slot < 2 ? -2.35 : 2.35;
  const lateral = slot % 2 === 0 ? -2.35 : 2.35;
  return [
    dx * (6.3 + radial) + px * lateral,
    dy * (6.3 + radial) + py * lateral,
  ];
}

function planeBoardPoint(
  plane: number,
  position: number,
  playerCount: number,
): [number, number] {
  if (position >= 57) return finishPoint(plane, playerCount);
  const color = flightPlaneColorIndex(plane, playerCount);
  return flightBoardPoint(color * 4 + (plane % 4), position, 4);
}

function baseBoardPoint(plane: number, playerCount: number): [number, number] {
  const color = flightPlaneColorIndex(plane, playerCount);
  return flightBoardPoint(color * 4 + (plane % 4), 0, 4);
}

function screenHeading(from: [number, number], to: [number, number]) {
  const a = projectPoint(camera, from[0], from[1], 0);
  const b = projectPoint(camera, to[0], to[1], 0);
  return (Math.atan2(b.x - a.x, -(b.y - a.y)) * 180) / Math.PI;
}

function planeHeading(
  plane: number,
  position: number,
  playerCount: number,
) {
  if (position <= 0) {
    return screenHeading(baseBoardPoint(plane, playerCount), [0, 0]);
  }
  if (position >= 57) {
    return screenHeading(finishPoint(plane, playerCount), [0, 0]);
  }
  const from = planeBoardPoint(plane, position, playerCount);
  const nextPosition = position + 1;
  const to =
    nextPosition >= 57
      ? finishPoint(plane, playerCount)
      : planeBoardPoint(plane, nextPosition, playerCount);
  return screenHeading(from, to);
}

function hopPath(
  positions: { x: number; y: number }[],
  liftFactor = 0.26,
) {
  if (!positions.length) return "";
  let path = `M${positions[0].x.toFixed(2)} ${positions[0].y.toFixed(2)}`;
  for (let index = 1; index < positions.length; index++) {
    const previous = positions[index - 1];
    const point = positions[index];
    const distance = Math.hypot(point.x - previous.x, point.y - previous.y);
    const lift = Math.min(26, 8 + distance * liftFactor);
    const midX = (previous.x + point.x) / 2;
    const midY = (previous.y + point.y) / 2;
    path += ` Q${midX.toFixed(2)} ${(midY - lift).toFixed(2)} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`;
  }
  return path;
}

const planeWingLeft = "M-2.2 -1.4 L-7.2 2.6 L-6.6 4.1 L-2.2 2.0 Z";
const planeWingRight = "M2.2 -1.4 L7.2 2.6 L6.6 4.1 L2.2 2.0 Z";
const planeTailLeft = "M-1.7 5.4 L-4.5 7.8 L-3.9 8.8 L-1.5 7.2 Z";
const planeTailRight = "M1.7 5.4 L4.5 7.8 L3.9 8.8 L1.5 7.2 Z";
const planeFuselage =
  "M0 -7.6 C1.6 -7.2 2.4 -5.8 2.4 -4 L2.4 5.2 C2.4 6.7 1.4 7.6 0 7.6 C-1.4 7.6 -2.4 6.7 -2.4 5.2 L-2.4 -4 C-2.4 -5.8 -1.6 -7.2 0 -7.6 Z";

function PlaneShape({
  color,
  number,
  ghost = false,
}: {
  color: number;
  number: number;
  ghost?: boolean;
}) {
  const palette = palettes[color];
  return (
    <g className="fxq-plane-art">
      <g transform="translate(0 1.7)" opacity="0.9">
        <path d={planeFuselage} fill={palette.side} />
        <path d={planeWingLeft} fill={palette.side} />
        <path d={planeWingRight} fill={palette.side} />
        <path d={planeTailLeft} fill={palette.side} />
        <path d={planeTailRight} fill={palette.side} />
      </g>
      <path
        d={planeWingLeft}
        fill={`url(#fxPlaneWing-${color})`}
        stroke={palette.dark}
        strokeOpacity="0.6"
        strokeWidth="0.38"
        strokeLinejoin="round"
      />
      <path
        d={planeWingRight}
        fill={`url(#fxPlaneWing-${color})`}
        stroke={palette.dark}
        strokeOpacity="0.6"
        strokeWidth="0.38"
        strokeLinejoin="round"
      />
      <path
        d={planeTailLeft}
        fill={`url(#fxPlaneWing-${color})`}
        stroke={palette.dark}
        strokeOpacity="0.6"
        strokeWidth="0.34"
        strokeLinejoin="round"
      />
      <path
        d={planeTailRight}
        fill={`url(#fxPlaneWing-${color})`}
        stroke={palette.dark}
        strokeOpacity="0.6"
        strokeWidth="0.34"
        strokeLinejoin="round"
      />
      <ellipse
        cx="-4.35"
        cy="2.15"
        rx="1.05"
        ry="1.55"
        fill={palette.side}
        stroke={palette.dark}
        strokeWidth="0.3"
      />
      <ellipse
        cx="4.35"
        cy="2.15"
        rx="1.05"
        ry="1.55"
        fill={palette.side}
        stroke={palette.dark}
        strokeWidth="0.3"
      />
      <path
        d={planeFuselage}
        fill={`url(#fxPlaneBody-${color})`}
        stroke={palette.dark}
        strokeOpacity="0.62"
        strokeWidth="0.42"
      />
      <path
        d="M-1.35 -5.6 C-0.6 -6.4 -0.1 -6.3 0.1 -5.2 L0.1 -4.2 L-1.15 -4.2 Z"
        fill="rgb(16 34 62)"
        fillOpacity="0.88"
      />
      <path
        d="M0.25 -5.35 C0.8 -5.8 1.15 -5.4 1.2 -4.75 L0.25 -4.75 Z"
        fill="rgb(255 255 255)"
        fillOpacity="0.45"
      />
      <path
        d="M-1.65 -2.6 L-1.65 3.8"
        stroke="rgb(255 255 255)"
        strokeOpacity="0.55"
        strokeWidth="0.55"
        strokeLinecap="round"
      />
      <path
        d="M-6.9 2.8 L-4.8 1.68 M6.9 2.8 L4.8 1.68"
        stroke={palette.cream}
        strokeOpacity="0.85"
        strokeWidth="0.5"
        strokeLinecap="round"
      />
      {!ghost && (
        <g>
          <circle
            cx="0"
            cy="5.55"
            r="1.85"
            fill={palette.cream}
            stroke={palette.dark}
            strokeOpacity="0.5"
            strokeWidth="0.28"
          />
          <text
            x="0"
            y="6.5"
            textAnchor="middle"
            fontSize="2.55"
            fontWeight="800"
            fill={palette.dark}
          >
            {number}
          </text>
        </g>
      )}
    </g>
  );
}

export function DieFace({ value }: { value: number }) {
  const positions: Record<number, [number, number][]> = {
    1: [[16, 16]],
    2: [
      [9.5, 9.5],
      [22.5, 22.5],
    ],
    3: [
      [9.5, 9.5],
      [16, 16],
      [22.5, 22.5],
    ],
    4: [
      [9.5, 9.5],
      [22.5, 9.5],
      [9.5, 22.5],
      [22.5, 22.5],
    ],
    5: [
      [9.5, 9.5],
      [22.5, 9.5],
      [16, 16],
      [9.5, 22.5],
      [22.5, 22.5],
    ],
    6: [
      [9.5, 8.5],
      [22.5, 8.5],
      [9.5, 16],
      [22.5, 16],
      [9.5, 23.5],
      [22.5, 23.5],
    ],
  };
  const pips = positions[value] ?? positions[1];
  const red = value === 1 || value === 4;
  return (
    <svg
      className="fxq-die"
      viewBox="0 0 32 32"
      role="img"
      aria-label={`骰子 ${value} 点`}
    >
      <rect className="fxq-die-body" x="2" y="2" width="28" height="28" rx="7" />
      <path
        d="M6 8.5C7.5 5.8 10.4 4.6 14 4.4"
        fill="none"
        stroke="rgb(255 255 255)"
        strokeOpacity="0.7"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      {pips.map(([cx, cy], index) => (
        <circle
          key={index}
          cx={cx}
          cy={cy}
          r="2.15"
          className={red ? "fxq-die-pip is-red" : "fxq-die-pip"}
        />
      ))}
    </svg>
  );
}

export function WeatherLayer({ weather }: { weather: FlightWeather }) {
  return (
    <div
      className={`flight-weather-layer weather-${weather}`}
      aria-hidden="true"
    >
      {Array.from({ length: 10 }, (_, index) => (
        <i key={index} style={{ "--index": index } as CSSProperties} />
      ))}
    </div>
  );
}

interface MoveActionCandidate {
  action: Extract<Action, { type: "fxq-move" }>;
  plane: number;
}

interface PlaneAnim {
  plane: number;
  route: number[];
  duration: number;
  key: string;
}

export function FlightTable({
  snapshot,
  view,
  act,
  replay,
  pending,
  animationActive = true,
  animationRate = 1,
  avatar,
  playersCollapsed,
  onTogglePlayers,
}: {
  snapshot: GameSnapshot;
  view: FlightView;
  act: (action: Action) => void;
  replay: boolean;
  pending: boolean;
  animationActive?: boolean;
  animationRate?: number;
  avatar: Omit<AvatarSurfaceProps, "index">;
  playersCollapsed: boolean;
  onTogglePlayers: () => void;
}) {
  const { game: gameMotion } = usePresentation();
  const actor = snapshot.actor;
  const playerCount = view.planePositionList.length / 4;
  const currentPlayer = view.state & 3;
  const rolled = Boolean(view.state & 4);
  const finished = snapshot.finished;
  const candidates = snapshot.candidates ?? [];
  const rollCandidate = candidates.find(
    (candidate): candidate is Candidate & {
      action: Extract<Action, { type: "fxq-roll" }>;
    } => candidate.action.type === "fxq-roll",
  );
  const moveCandidates: MoveActionCandidate[] = candidates
    .filter(
      (candidate): candidate is Candidate & {
        action: Extract<Action, { type: "fxq-move" }>;
      } => candidate.action.type === "fxq-move",
    )
    .map((candidate) => ({
      action: candidate.action,
      plane: candidate.action.plane,
    }));
  const interactive =
    actor >= 0 &&
    !replay &&
    !pending &&
    !finished &&
    currentPlayer === actor;
  const previews = useMemo(
    () =>
      actor >= 0
        ? flightMovePreviews(view, actor, candidates)
        : [],
    [view, actor, candidates],
  );
  const previewByPlane = useMemo(() => {
    const map = new Map<number, FlightMovePreview>();
    for (const preview of previews) map.set(preview.plane, preview);
    return map;
  }, [previews]);

  const [hoveredPlane, setHoveredPlane] = useState<number | null>(null);
  const [planeAnim, setPlaneAnim] = useState<PlaneAnim[]>([]);
  const [rollAnim, setRollAnim] = useState<{
    token: string;
    value: number;
  } | null>(null);
  const animate =
    animationActive &&
    !snapshot.paused &&
    !replay &&
    gameMotion !== "reduced";

  const previousView = useRef<{ key: string; view: FlightView }>();
  useEffect(() => {
    const key = `${snapshot.room}:${snapshot.playId ?? ""}:${snapshot.actor}`;
    const before = previousView.current;
    previousView.current = { key, view };
    if (!before || before.key !== key) return;
    if (view.lastDice > 0 && view.lastDice !== before.view.lastDice) {
      if (animate) {
        const token = `${snapshot.version}:${view.lastDice}`;
        setRollAnim({ token, value: view.lastDice });
        const timer = window.setTimeout(
          () =>
            setRollAnim((current) =>
              current?.token === token ? null : current,
            ),
          760,
        );
        return () => window.clearTimeout(timer);
      }
    }
    if (!animate) return;
    const animations: PlaneAnim[] = [];
    for (let plane = 0; plane < view.planePositionList.length; plane++) {
      const previousPosition = before.view.planePositionList[plane] ?? 0;
      const nextPosition = view.planePositionList[plane] ?? 0;
      if (previousPosition === nextPosition) continue;
      const rawRoute =
        view.lastAirline[0] === plane
          ? [
              previousPosition,
              ...view.lastAirline.slice(1),
              nextPosition,
            ]
          : [previousPosition, nextPosition];
      const route: number[] = [];
      for (const value of rawRoute) {
        if (route.at(-1) !== value) route.push(value);
      }
      if (route.length < 2) continue;
      const duration =
        Math.max(420, (route.length - 1) * 210) /
        Math.max(0.25, Math.min(4, animationRate));
      animations.push({
        plane,
        route,
        duration,
        key: `${snapshot.version}:${plane}`,
      });
    }
    if (!animations.length) return;
    setPlaneAnim(animations);
    const longest = Math.max(...animations.map((item) => item.duration));
    const timer = window.setTimeout(() => setPlaneAnim([]), longest + 100);
    return () => window.clearTimeout(timer);
  }, [
    view,
    snapshot.version,
    snapshot.room,
    snapshot.playId,
    snapshot.actor,
    snapshot.paused,
    replay,
    animate,
    animationRate,
  ]);

  useEffect(() => {
    setHoveredPlane(null);
  }, [snapshot.version, view.state, snapshot.actor]);

  const activePlane =
    hoveredPlane != null && previewByPlane.has(hoveredPlane)
      ? hoveredPlane
      : previews.length === 1
        ? previews[0].plane
        : null;
  const activePreview =
    activePlane != null ? previewByPlane.get(activePlane) : undefined;

  const finishOwner = actor >= 0 ? actor : currentPlayer;
  const finishColor = flightPlayerColorIndex(finishOwner, playerCount);

  const planeViews = useMemo(() => {
    const animating = new Set(planeAnim.map((item) => item.plane));
    return view.planePositionList
      .map((position, plane) => {
        const hidden = animating.has(plane);
        if (hidden) return null;
        const color = flightPlaneColorIndex(plane, playerCount);
        const palette = palettes[color];
        const finishedPlane = position >= 57;
        const baseCoord = planeBoardPoint(plane, position, playerCount);
        const base = projectPoint(camera, baseCoord[0], baseCoord[1], 0);
        const top = projectPoint(
          camera,
          baseCoord[0],
          baseCoord[1],
          finishedPlane ? PLANE_LIFT - 1.1 : PLANE_LIFT,
        );
        const heading = planeHeading(plane, position, playerCount);
        const size =
          (finishedPlane ? 0.48 : 0.72) * top.scale;
        const selectable =
          interactive &&
          candidates.some(
            (candidate) =>
              candidate.action.type === "fxq-move" &&
              candidate.action.plane === plane,
          );
        return {
          plane,
          position,
          color,
          palette,
          finishedPlane,
          base,
          top,
          heading,
          size,
          selectable,
          number: (plane % 4) + 1,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => a.base.y - b.base.y || a.plane - b.plane);
  }, [
    view.planePositionList,
    playerCount,
    planeAnim,
    interactive,
    candidates,
  ]);

  const landingMarkers = useMemo(() => {
    const seen = new Map<string, number>();
    return previews.map((preview) => {
      const coordinate = planeBoardPoint(
        preview.plane,
        preview.to,
        playerCount,
      );
      const base = projectPoint(camera, coordinate[0], coordinate[1], 0);
      const point = projectPoint(
        camera,
        coordinate[0],
        coordinate[1],
        6.2,
      );
      const rawKey = `${Math.round(point.x)}:${Math.round(point.y)}`;
      const count = seen.get(rawKey) ?? 0;
      seen.set(rawKey, count + 1);
      const offsetX = count === 0 ? 0 : (count % 2 === 1 ? -1 : 1) * count * 4.8;
      return {
        preview,
        coordinate,
        base,
        point: { x: point.x + offsetX, y: point.y - Math.floor(count / 2) * 4 },
      };
    });
  }, [previews, playerCount]);

  const activeAction = (plane: number) =>
    moveCandidates.find((item) => item.plane === plane);

  const choosePlane = (plane: number) => {
    if (!interactive) return;
    const item = activeAction(plane);
    if (item) act(item.action);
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

  const turnSeat = snapshot.seats[currentPlayer];
  const turnName = turnSeat?.name ?? `玩家${currentPlayer + 1}`;
  const champion = finished ? view.winners[0] : undefined;
  const rollLabel = rollCandidate ? "掷骰子" : rolled ? "已掷骰" : "等待轮次";
  const winnerText = finished
    ? champion != null
      ? champion === actor
        ? "恭喜你获得冠军！"
        : `恭喜 ${snapshot.seats[champion]?.name ?? `玩家${champion + 1}`} 获得冠军！`
      : "本局结束"
    : actor < 0
      ? "观战中"
      : currentPlayer !== actor
        ? `等待 ${turnName} 行动`
        : !rolled
          ? "轮到你掷骰子"
          : view.sixTimes >= 3
            ? "连续三次六点，选择一架飞机返航"
            : "选择一架高亮的飞机起飞或移动";

  const boardMarker = (
    <>
      <defs>
        <radialGradient id="fxShadow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgb(4 14 30)" stopOpacity="0.55" />
          <stop offset="68%" stopColor="rgb(4 14 30)" stopOpacity="0.26" />
          <stop offset="100%" stopColor="rgb(4 14 30)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="fxSlabSide" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="rgb(16 50 88)" />
          <stop offset="100%" stopColor="rgb(7 24 46)" />
        </linearGradient>
        <linearGradient id="fxRim" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="rgb(52 138 206)" />
          <stop offset="48%" stopColor="rgb(30 102 166)" />
          <stop offset="100%" stopColor="rgb(18 68 122)" />
        </linearGradient>
        <linearGradient id="fxMap" x1="10%" y1="0%" x2="86%" y2="100%">
          <stop offset="0%" stopColor="rgb(253 247 230)" />
          <stop offset="52%" stopColor="rgb(241 231 208)" />
          <stop offset="100%" stopColor="rgb(224 209 180)" />
        </linearGradient>
        <radialGradient id="fxMapGlow" cx="38%" cy="26%" r="78%">
          <stop offset="0%" stopColor="rgb(255 255 255)" stopOpacity="0.5" />
          <stop offset="55%" stopColor="rgb(255 248 228)" stopOpacity="0.12" />
          <stop offset="100%" stopColor="rgb(110 82 48)" stopOpacity="0.12" />
        </radialGradient>
        <linearGradient id="fxTile" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="rgb(255 250 238)" />
          <stop offset="100%" stopColor="rgb(232 216 186)" />
        </linearGradient>
        <linearGradient id="fxTileEdge" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="rgb(162 136 100)" />
          <stop offset="100%" stopColor="rgb(120 96 66)" />
        </linearGradient>
        <radialGradient id="fxHub" cx="36%" cy="28%" r="76%">
          <stop offset="0%" stopColor="rgb(240 252 255)" />
          <stop offset="42%" stopColor="rgb(146 212 244)" />
          <stop offset="100%" stopColor="rgb(34 112 176)" />
        </radialGradient>
        <radialGradient id="fxHubSide" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgb(20 74 128)" />
          <stop offset="100%" stopColor="rgb(10 40 80)" />
        </radialGradient>
        {palettes.map((palette, index) => (
          <g key={index}>
            <linearGradient
              id={`fxBase-${index}`}
              x1="14%"
              y1="0%"
              x2="86%"
              y2="100%"
            >
              <stop offset="0%" stopColor={palette.light} />
              <stop offset="46%" stopColor={palette.base} />
              <stop offset="100%" stopColor={palette.dark} />
            </linearGradient>
            <linearGradient
              id={`fxLane-${index}`}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor={palette.light} />
              <stop offset="58%" stopColor={palette.base} />
              <stop offset="100%" stopColor={palette.dark} />
            </linearGradient>
            <radialGradient
              id={`fxPlaneBody-${index}`}
              cx="34%"
              cy="24%"
              r="82%"
            >
              <stop offset="0%" stopColor={palette.cream} />
              <stop offset="22%" stopColor={palette.light} />
              <stop offset="58%" stopColor={palette.base} />
              <stop offset="100%" stopColor={palette.dark} />
            </radialGradient>
            <linearGradient
              id={`fxPlaneWing-${index}`}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor={palette.light} />
              <stop offset="46%" stopColor={palette.base} />
              <stop offset="100%" stopColor={palette.dark} />
            </linearGradient>
            <radialGradient
              id={`fxPlaneShadow-${index}`}
              cx="50%"
              cy="50%"
              r="50%"
            >
              <stop offset="0%" stopColor="rgb(5 16 32)" stopOpacity="0.48" />
              <stop offset="100%" stopColor="rgb(5 16 32)" stopOpacity="0" />
            </radialGradient>
          </g>
        ))}
        <clipPath id="fxMapClip">
          <path d={roundedRectPath(camera, -76, -76, 76, 76, 11)} />
        </clipPath>
      </defs>

      <ellipse
        className="fxq-board-shadow"
        cx="0"
        cy="34"
        rx="92"
        ry="66"
        fill="url(#fxShadow)"
      />

      <g className="fxq-slab">
        <path
          d={roundedRectPath(camera, -85, -85, 85, 85, 15)}
          transform="translate(0 11)"
          fill="url(#fxSlabSide)"
        />
        <path
          d={roundedRectPath(camera, -85, -85, 85, 85, 15)}
          transform="translate(0 5.5)"
          fill="rgb(12 40 72)"
        />
        <path
          d={roundedRectPath(camera, -85, -85, 85, 85, 15)}
          fill="url(#fxRim)"
        />
        <path
          d={roundedRectPath(camera, -77.5, -77.5, 77.5, 77.5, 12.5)}
          fill="rgb(12 48 86)"
          opacity="0.55"
        />
        <path
          d={roundedRectPath(camera, -76, -76, 76, 76, 11)}
          fill="url(#fxMap)"
        />
        <g clipPath="url(#fxMapClip)">
          <image
            href="/art/table/paper-grain.webp"
            x="-100"
            y="-96"
            width="200"
            height="196"
            preserveAspectRatio="none"
            opacity="0.22"
          />
          <ellipse
            cx="0"
            cy="2"
            rx="104"
            ry="76"
            fill="url(#fxMapGlow)"
          />
          <path
            d={roundedRectPath(camera, -72, -72, 72, 72, 8.5)}
            fill="none"
            stroke="rgb(190 142 64)"
            strokeOpacity="0.4"
            strokeWidth="0.8"
            strokeDasharray="2.4 1.8"
          />
          <path
            d="M-76 0 H76 M0 -76 V76"
            stroke="rgb(132 104 68)"
            strokeOpacity="0.1"
            strokeWidth="0.6"
          />
          <ellipse
            cx="0"
            cy="0"
            rx="39"
            ry="28.08"
            fill="none"
            stroke="rgb(148 116 72)"
            strokeOpacity="0.14"
            strokeWidth="0.7"
            strokeDasharray="2 2"
          />
          <ellipse
            cx="0"
            cy="0"
            rx="61"
            ry="43.92"
            fill="none"
            stroke="rgb(148 116 72)"
            strokeOpacity="0.1"
            strokeWidth="0.6"
          />
        </g>
        <path
          d={roundedRectPath(camera, -85, -85, 85, 85, 15)}
          fill="none"
          stroke="rgb(236 248 255 / 38%)"
          strokeWidth="1"
        />
        <path
          d={roundedRectPath(camera, -76, -76, 76, 76, 11)}
          fill="none"
          stroke="rgb(128 94 54 / 34%)"
          strokeWidth="0.9"
        />
      </g>

      <g className="fxq-bases">
        {baseCenters.map(([cx, cy], color) => {
          const palette = palettes[color];
          const center = projectPoint(camera, cx, cy, 0);
          const top = projectPoint(camera, cx, cy, 2.6);
          const side = roundedRectPath(
            camera,
            cx - 12.5,
            cy - 12.5,
            cx + 12.5,
            cy + 12.5,
            5,
            0,
          );
          const path = roundedRectPath(
            camera,
            cx - 12.5,
            cy - 12.5,
            cx + 12.5,
            cy + 12.5,
            5,
            2.6,
          );
          const bay = roundedRectPath(
            camera,
            cx - 9.6,
            cy - 9.6,
            cx + 9.6,
            cy + 9.6,
            3.4,
            2.7,
          );
          return (
            <g key={color} className="fxq-base">
              <ellipse
                cx={center.x + 1.2}
                cy={center.y + 3.4}
                rx={15.5 * center.scale}
                ry={15.5 * center.scale * squash}
                fill="url(#fxShadow)"
                opacity="0.65"
              />
              <path d={side} transform="translate(0 3.2)" fill={palette.side} />
              <path
                d={side}
                transform="translate(0 1.6)"
                fill={palette.dark}
              />
              <path
                d={path}
                fill={`url(#fxBase-${color})`}
                stroke={palette.light}
                strokeOpacity="0.55"
                strokeWidth="0.75"
              />
              <path
                d={bay}
                fill={palette.dark}
                fillOpacity="0.32"
                stroke={palette.cream}
                strokeOpacity="0.28"
                strokeWidth="0.5"
              />
              {baseSlots[color].map(([u, v], slot) => {
                const slotPoint = projectPoint(camera, u, v, 2.7);
                return (
                  <ellipse
                    key={slot}
                    cx={slotPoint.x}
                    cy={slotPoint.y}
                    rx={5.1 * slotPoint.scale}
                    ry={5.1 * slotPoint.scale * squash}
                    fill={palette.cream}
                    fillOpacity="0.18"
                    stroke={palette.cream}
                    strokeOpacity="0.38"
                    strokeWidth="0.55"
                  />
                );
              })}
              <ellipse
                cx={top.x}
                cy={top.y}
                rx={2.2 * top.scale}
                ry={2.2 * top.scale * squash}
                fill={palette.cream}
                fillOpacity="0.6"
              />
            </g>
          );
        })}
      </g>

      <g className="fxq-tiles">
        {ringTiles.map((tile, index) => {
          const bottom = projectPoint(camera, tile.u, tile.v, 0);
          const top = projectPoint(camera, tile.u, tile.v, TILE_THICKNESS);
          const palette =
            tile.startColor != null ? palettes[tile.startColor] : null;
          const sidePath = roundedRectPath(
            camera,
            tile.u - 4.55,
            tile.v - 4.55,
            tile.u + 4.55,
            tile.v + 4.55,
            1.9,
            0,
          );
          const topPath = roundedRectPath(
            camera,
            tile.u - 4.55,
            tile.v - 4.55,
            tile.u + 4.55,
            tile.v + 4.55,
            1.9,
            TILE_THICKNESS,
          );
          const innerRx = 2.1 * top.scale;
          const startAngle =
            tile.startColor != null
              ? screenHeading(
                  [tile.u, tile.v],
                  boardPoint(tile.startColor, 2),
                )
              : 0;
          return (
            <g
              key={`${tile.u}:${tile.v}:${index}`}
              className={palette ? "fxq-start-tile" : "fxq-track-tile"}
            >
              <ellipse
                cx={bottom.x + 0.8}
                cy={bottom.y + 2.1}
                rx={5.6 * bottom.scale}
                ry={5.6 * bottom.scale * squash}
                fill="url(#fxShadow)"
                opacity="0.55"
              />
              <path
                d={sidePath}
                transform="translate(0 1.1)"
                fill={palette ? palette.side : "url(#fxTileEdge)"}
              />
              <path
                d={topPath}
                fill={
                  palette
                    ? `url(#fxLane-${tile.startColor})`
                    : "url(#fxTile)"
                }
                stroke={
                  palette ? palette.light : "rgb(150 122 84 / 45%)"
                }
                strokeWidth="0.55"
              />
              {palette ? (
                <g
                  transform={`translate(${top.x.toFixed(2)} ${top.y.toFixed(2)}) rotate(${startAngle.toFixed(1)}) scale(${top.scale.toFixed(3)})`}
                >
                  <circle
                    cx="0"
                    cy="0"
                    r="2.9"
                    fill={palette.cream}
                    fillOpacity="0.28"
                    stroke={palette.cream}
                    strokeOpacity="0.75"
                    strokeWidth="0.45"
                  />
                  <path
                    d="M-1.6 -1.35 L1.45 0 L-1.6 1.35 L-1.05 0 Z"
                    fill={palette.cream}
                    fillOpacity="0.92"
                  />
                </g>
              ) : (
                <>
                  <ellipse
                    cx={top.x}
                    cy={top.y}
                    rx={innerRx}
                    ry={innerRx * squash}
                    fill="rgb(152 122 82)"
                    fillOpacity="0.16"
                  />
                  {tile.jump && (
                    <ellipse
                      cx={top.x}
                      cy={top.y}
                      rx={innerRx * 0.55}
                      ry={innerRx * 0.55 * squash}
                      fill="rgb(228 164 62)"
                      fillOpacity="0.78"
                    />
                  )}
                </>
              )}
            </g>
          );
        })}

        {laneTiles.map((tile) => {
          const palette = palettes[tile.color];
          const bottom = projectPoint(camera, tile.u, tile.v, 0);
          const top = projectPoint(camera, tile.u, tile.v, TILE_THICKNESS);
          const sidePath = roundedRectPath(
            camera,
            tile.u - 4.35,
            tile.v - 4.35,
            tile.u + 4.35,
            tile.v + 4.35,
            1.9,
            0,
          );
          const topPath = roundedRectPath(
            camera,
            tile.u - 4.35,
            tile.v - 4.35,
            tile.u + 4.35,
            tile.v + 4.35,
            1.9,
            TILE_THICKNESS,
          );
          const angle = screenHeading(
            [tile.u, tile.v],
            [tile.nu, tile.nv],
          );
          return (
            <g key={`lane-${tile.color}-${tile.position}`}>
              <ellipse
                cx={bottom.x + 0.8}
                cy={bottom.y + 2}
                rx={5.4 * bottom.scale}
                ry={5.4 * bottom.scale * squash}
                fill="url(#fxShadow)"
                opacity="0.5"
              />
              <path
                d={sidePath}
                transform="translate(0 1.1)"
                fill={palette.side}
              />
              <path
                d={topPath}
                fill={`url(#fxLane-${tile.color})`}
                stroke={palette.light}
                strokeOpacity="0.5"
                strokeWidth="0.5"
              />
              <g
                transform={`translate(${top.x.toFixed(2)} ${top.y.toFixed(2)}) rotate(${angle.toFixed(1)}) scale(${top.scale.toFixed(3)})`}
              >
                <path
                  d="M-1.35 -1.25 L1.25 0 L-1.35 1.25 L-0.82 0 Z"
                  fill={palette.cream}
                  fillOpacity="0.82"
                />
              </g>
            </g>
          );
        })}
      </g>

      <g className="fxq-hub">
        <ellipse
          cx={projectPoint(camera, 0, 0, 0).x}
          cy={projectPoint(camera, 0, 0, 0).y + 2}
          rx={15.5 * projectPoint(camera, 0, 0, 0).scale}
          ry={15.5 * projectPoint(camera, 0, 0, 0).scale * squash}
          fill="url(#fxShadow)"
          opacity="0.6"
        />
        <ellipse
          cx={projectPoint(camera, 0, 0, 0).x}
          cy={projectPoint(camera, 0, 0, 0).y + 2.4}
          rx={14 * projectPoint(camera, 0, 0, 0).scale}
          ry={14 * projectPoint(camera, 0, 0, 0).scale * squash}
          fill="url(#fxHubSide)"
        />
        <ellipse
          cx={projectPoint(camera, 0, 0, 3).x}
          cy={projectPoint(camera, 0, 0, 3).y}
          rx={14 * projectPoint(camera, 0, 0, 3).scale}
          ry={14 * projectPoint(camera, 0, 0, 3).scale * squash}
          fill="url(#fxHub)"
          stroke="rgb(255 255 255 / 72%)"
          strokeWidth="0.8"
        />
        <ellipse
          cx={projectPoint(camera, 0, 0, 3.1).x}
          cy={projectPoint(camera, 0, 0, 3.1).y}
          rx={9.2 * projectPoint(camera, 0, 0, 3.1).scale}
          ry={9.2 * projectPoint(camera, 0, 0, 3.1).scale * squash}
          fill="none"
          stroke="rgb(24 84 140 / 42%)"
          strokeWidth="0.65"
          strokeDasharray="1.8 1.4"
        />
        {[0, 1, 2, 3].map((color) => {
          const palette = palettes[color];
          const [dx, dy] = colorDirections[color];
          const point = projectPoint(camera, dx * 10.4, dy * 10.4, 3.2);
          return (
            <ellipse
              key={color}
              cx={point.x}
              cy={point.y}
              rx={1.9 * point.scale}
              ry={1.9 * point.scale * squash}
              fill={palette.light}
              stroke={palette.dark}
              strokeOpacity="0.45"
              strokeWidth="0.4"
            />
          );
        })}
        <ellipse
          cx={projectPoint(camera, 0, 0, 3.3).x}
          cy={projectPoint(camera, 0, 0, 3.3).y}
          rx={2.2 * projectPoint(camera, 0, 0, 3.3).scale}
          ry={2.2 * projectPoint(camera, 0, 0, 3.3).scale * squash}
          fill="rgb(255 250 232 / 86%)"
        />
      </g>

      <g className="fxq-board-markers">
        <g
          className="flight-finish-marker"
          transform={(() => {
            const [u, v] = boardPoint(finishColor, 57);
            const point = projectPoint(camera, u, v, 4.1);
            return `translate(${point.x.toFixed(2)} ${point.y.toFixed(2)})`;
          })()}
        >
          <circle
            r="4.1"
            data-guide-target={actor >= 0 ? "fxq.finish" : undefined}
          />
          <text y="1.35">终</text>
        </g>
        {view.special?.checkpoints.map((position) => {
          const color = finishColor;
          const [u, v] = boardPoint(color, position);
          const point = projectPoint(camera, u, v, 4.4);
          return (
            <g
              key={`checkpoint-${position}`}
              className="flight-checkpoint-marker"
              transform={`translate(${point.x.toFixed(2)} ${point.y.toFixed(2)})`}
            >
              <circle
                r="4.1"
                data-guide-target={
                  actor >= 0 ? "fxq.checkpoint" : undefined
                }
                data-guide-id={position}
              />
              <text y="1.3">+1</text>
            </g>
          );
        })}
      </g>

      <g className="fxq-planes">
        {planeViews.map((plane) => (
          <g
            key={plane.plane}
            className={`fxq-plane${plane.selectable ? " fxq-selectable-plane" : ""}${plane.finishedPlane ? " is-finished" : ""}`}
            data-guide-target={plane.selectable ? "fxq.plane" : undefined}
            data-guide-id={plane.selectable ? plane.plane : undefined}
            data-motion-key={`fxq-plane-${plane.plane}`}
            role={plane.selectable ? "button" : undefined}
            tabIndex={plane.selectable ? 0 : undefined}
            aria-label={`${plane.palette.name}色 ${plane.number} 号飞机${plane.selectable ? "，可移动" : ""}`}
            onClick={() => choosePlane(plane.plane)}
            onKeyDown={(event) =>
              keyActivate(event, () => choosePlane(plane.plane))
            }
            onMouseEnter={() => setHoveredPlane(plane.plane)}
            onMouseLeave={() =>
              setHoveredPlane((value) =>
                value === plane.plane ? null : value,
              )
            }
            onFocus={() => setHoveredPlane(plane.plane)}
            onBlur={() =>
              setHoveredPlane((value) =>
                value === plane.plane ? null : value,
              )
            }
          >
            <ellipse
              cx={plane.base.x + 1.2}
              cy={plane.base.y + 2.6}
              rx={(plane.finishedPlane ? 4.4 : 6.1) * plane.base.scale}
              ry={(plane.finishedPlane ? 4.4 : 6.1) * plane.base.scale * squash}
              fill={`url(#fxPlaneShadow-${plane.color})`}
            />
            {plane.selectable && (
              <ellipse
                cx={plane.base.x}
                cy={plane.base.y}
                rx={6.6 * plane.base.scale}
                ry={6.6 * plane.base.scale * squash}
                fill="none"
                stroke={plane.palette.light}
                strokeWidth="1.4"
                strokeDasharray="2.6 2"
                className="fxq-plane-halo"
              />
            )}
            <g
              transform={`translate(${plane.top.x.toFixed(2)} ${plane.top.y.toFixed(2)}) rotate(${plane.heading.toFixed(1)}) scale(${plane.size.toFixed(3)})`}
            >
              <g className="fxq-plane-body">
                <PlaneShape color={plane.color} number={plane.number} />
              </g>
            </g>
          </g>
        ))}
      </g>

      {activePreview &&
        (() => {
          const fromCoord = planeBoardPoint(
            activePreview.plane,
            activePreview.from,
            playerCount,
          );
          const toCoord = planeBoardPoint(
            activePreview.plane,
            activePreview.to,
            playerCount,
          );
          const from = projectPoint(camera, fromCoord[0], fromCoord[1], 3);
          const to = projectPoint(camera, toCoord[0], toCoord[1], 3);
          const distance = Math.hypot(to.x - from.x, to.y - from.y);
          const lift = Math.min(26, 9 + distance * 0.3);
          const midX = (from.x + to.x) / 2;
          const midY = (from.y + to.y) / 2;
          const palette =
            palettes[
              flightPlaneColorIndex(activePreview.plane, playerCount)
            ];
          return (
            <g className="fxq-flight-path-group" aria-hidden="true">
              <path
                d={`M${from.x.toFixed(2)} ${from.y.toFixed(2)} Q${midX.toFixed(2)} ${(midY - lift).toFixed(2)} ${to.x.toFixed(2)} ${to.y.toFixed(2)}`}
                fill="none"
                stroke={palette.light}
                strokeOpacity="0.28"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <path
                d={`M${from.x.toFixed(2)} ${from.y.toFixed(2)} Q${midX.toFixed(2)} ${(midY - lift).toFixed(2)} ${to.x.toFixed(2)} ${to.y.toFixed(2)}`}
                fill="none"
                stroke={palette.cream}
                strokeOpacity="0.95"
                strokeWidth="1.1"
                strokeLinecap="round"
                strokeDasharray="2.4 2"
                className="fxq-flight-path"
              />
            </g>
          );
        })()}

      <g className="fxq-landings">
        {landingMarkers.map(({ preview, point, base }) => {
          const item = activeAction(preview.plane);
          const palette = palettes[flightPlaneColorIndex(preview.plane, playerCount)];
          return (
            <g
              key={`landing-${preview.plane}`}
              className={`flight-landing-marker${preview.returned ? " is-returned" : ""}${preview.finish ? " is-finish" : ""}${preview.checkpoint ? " is-checkpoint" : ""}`}
              transform={`translate(${point.x.toFixed(2)} ${point.y.toFixed(2)})`}
              role={item && interactive ? "button" : undefined}
              tabIndex={item && interactive ? 0 : undefined}
              aria-label={`${preview.plane % 4 + 1} 号飞机落点`}
              onClick={() => item && interactive && act(item.action)}
              onKeyDown={(event) =>
                item &&
                interactive &&
                keyActivate(event, () => act(item.action))
              }
              onMouseEnter={() => setHoveredPlane(preview.plane)}
              onMouseLeave={() =>
                setHoveredPlane((value) =>
                  value === preview.plane ? null : value,
                )
              }
            >
              <ellipse
                cx={base.x - point.x}
                cy={base.y - point.y + 1.5}
                rx={5.7 * base.scale}
                ry={5.7 * base.scale * squash}
                fill={palette.light}
                fillOpacity="0.24"
              />
              <circle
                r="4.9"
                data-guide-target={actor >= 0 ? "fxq.landing" : undefined}
                data-guide-id={preview.plane}
              />
              <circle
                r="2.3"
                fill={palette.cream}
                fillOpacity="0.88"
                stroke={palette.dark}
                strokeOpacity="0.55"
                strokeWidth="0.45"
              />
              <text y="1.3" className="fxq-landing-number">
                {(preview.plane % 4) + 1}
              </text>
              {preview.weatherMove !== 0 && (
                <text className="flight-weather-delta" y="-6.6">
                  {preview.weatherMove > 0 ? "+" : ""}
                  {preview.weatherMove}
                </text>
              )}
              {preview.boost > 0 && (
                <text className="flight-boost-delta" y="-10.8">
                  +{preview.boost}
                </text>
              )}
              {preview.returned && (
                <text className="fxq-landing-tag" y="9.6">
                  返航
                </text>
              )}
              {preview.finish && (
                <text className="fxq-landing-tag is-finish" y="9.6">
                  到达
                </text>
              )}
            </g>
          );
        })}
      </g>

      {planeAnim.map((animation) => {
        const color = flightPlaneColorIndex(animation.plane, playerCount);
        const bases = animation.route.map((position) => {
          const coord = planeBoardPoint(
            animation.plane,
            position,
            playerCount,
          );
          return projectPoint(camera, coord[0], coord[1], 0);
        });
        const shadowRoute = projectedPointPath(
          camera,
          animation.route.map((position) =>
            planeBoardPoint(animation.plane, position, playerCount),
          ),
          0,
        );
        return (
          <g
            key={animation.key}
            className="fxq-anim-ghost"
            aria-hidden="true"
          >
            <ellipse
              rx={5.6}
              ry={5.6 * squash}
              fill={`url(#fxPlaneShadow-${color})`}
            >
              <animateMotion
                path={shadowRoute}
                dur={`${animation.duration}ms`}
                fill="freeze"
              />
            </ellipse>
            <g>
              <animateMotion
                path={hopPath(bases.map((p) => ({ x: p.x, y: p.y })))}
                dur={`${animation.duration}ms`}
                fill="freeze"
                rotate="auto"
                calcMode="linear"
              />
              <g transform="rotate(90) scale(0.72)">
                <PlaneShape
                  color={color}
                  number={(animation.plane % 4) + 1}
                  ghost
                />
              </g>
            </g>
          </g>
        );
      })}
    </>
  );

  return (
    <div
      className="flight-25d"
      data-mode={view.special ? "storm" : "classic"}
      data-turn={currentPlayer === actor && !finished ? "self" : "other"}
      data-finished={finished ? "true" : undefined}
    >
      <div
        className="flex justify-evenly flight-players"
        aria-label="玩家"
      >
        {Array.from({ length: playerCount }, (_, player) => {
          const seat = snapshot.seats[player];
          const color = flightPlayerColorIndex(player, playerCount);
          const palette = palettes[color];
          const isActive = !finished && currentPlayer === player;
          const planes = view.planePositionList.slice(player * 4, player * 4 + 4);
          const rank = view.winners.indexOf(player);
          let attacks = 0;
          for (let other = 0; other < playerCount; other++) {
            if (other === player) continue;
            const value = (view.attack[player] >> (5 * other)) & 31;
            attacks += value > 30 ? 30 : value;
          }
          return (
            <div
              key={player}
              className={`flight-seat${isActive ? " is-turn" : ""}${player === actor ? " is-self" : ""}`}
            >
              <AvatarSurface
                {...avatar}
                index={player}
                showName={false}
                isTurn={isActive}
              />
              <div className="flight-seat-copy">
                <strong>
                  {seat?.name ?? `玩家${player + 1}`}
                  {player === actor && !replay ? "（你）" : ""}
                </strong>
                <span>
                  {rank >= 0 ? `第 ${rank + 1} 名` : `${palette.name}色`}
                  {attacks > 0 ? ` · 击落 ${attacks}` : ""}
                </span>
                <div className="flight-seat-planes" aria-hidden="true">
                  {planes.map((position, index) => (
                    <i
                      key={index}
                      data-state={
                        position >= 57
                          ? "done"
                          : position > 0
                            ? "air"
                            : "base"
                      }
                      style={{ "--player-color": palette.base } as CSSProperties}
                    />
                  ))}
                </div>
              </div>
              <span
                className="flight-seat-swatch"
                style={{
                  background: `linear-gradient(150deg, ${palette.light}, ${palette.base} 55%, ${palette.dark})`,
                }}
                aria-hidden="true"
              />
            </div>
          );
        })}
      </div>

      <FlightSpecialPanel
        view={view}
        snapshot={snapshot}
        act={act}
        replay={replay}
        playersCollapsed={playersCollapsed}
        onTogglePlayers={onTogglePlayers}
      />

      <div className="flight-board-stage">
        <div className="map-scroll flight-map-scroll">
          <div className="map-canvas flight-map-canvas">
            <div className="fitted-map flight-board-shell">
              <svg
                className="flight-board-svg"
                viewBox={VIEW_BOX}
                role="img"
                aria-label={`飞行棋棋盘，第 ${view.special ? `风暴航线第 ${view.special.round} 轮` : "普通航线"}`}
              >
                {boardMarker}
              </svg>
            </div>
          </div>
        </div>
        <div className="flight-board-overlay">
          {view.special && <WeatherLayer weather={view.special.weather} />}
        </div>
        {rollAnim && (
          <div
            key={rollAnim.token}
            className="flight-dice-roll"
            role="status"
            aria-label={`掷出 ${rollAnim.value} 点`}
          >
            <DieFace value={rollAnim.value} />
          </div>
        )}
      </div>

      <div className="text-center flight-actions">
        <div className="flight-action-copy">
          <strong>{winnerText}</strong>
          <span>
            {actor >= 0 && !finished
              ? `你是${palettes[flightPlayerColorIndex(actor, playerCount)].name}色`
              : finished
                ? view.special?.lastEffect
                  ? `本轮${flightWeatherEffect(view.special.lastEffect.weather).label}：${view.special.lastEffect.from} → ${view.special.lastEffect.to} 格`
                  : "对局已结束"
                : "正在观战"}
            {view.lastDice > 0 && !finished
              ? ` · 本次 ${view.lastDice} 点`
              : ""}
          </span>
        </div>
        <div className="flight-roll-wrap">
          {view.lastDice > 0 && (
            <div className="flight-dice-result" aria-hidden="true">
              <DieFace value={view.lastDice} />
            </div>
          )}
          <button
            type="button"
            className="primary flight-roll-button"
            data-guide-target="fxq.roll"
            disabled={!rollCandidate || !interactive}
            onClick={() => rollCandidate && interactive && act(rollCandidate.action)}
          >
            {rollLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
