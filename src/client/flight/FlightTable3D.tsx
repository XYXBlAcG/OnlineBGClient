import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import type { Action, Candidate, FlightView } from "../../domain/types";
import {
  flightMovePreviews,
  flightPlaneColorIndex,
  flightPlayerColorIndex,
  flightWeatherEffect,
} from "../../domain/flight";
import { courierArt, squadronMark } from "./courierPlane";
import { flightLandingSummary } from "./flightHints";
import type { GameSnapshot } from "../OriginalGame";
import { AvatarSurface, type AvatarSurfaceProps } from "../AvatarSurface";
import { usePresentation } from "../motion";
import { useLayoutEffectSafe } from "../use-layout-effect";
import type { Scene3dQuality } from "../scene3d/environment";
import {
  FlightScene3D,
  type FlightOverlayLayout,
  type FlightPlaneAnimation,
  type FlightSceneStatus,
} from "./FlightScene3D";
import { FlightSpecialPanel } from "./FlightSpecialPanel";
import "./flight.css";
import "./flight-25d.css";
import "./flight-3d.css";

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

interface MoveActionCandidate {
  action: Extract<Action, { type: "fxq-move" }>;
  plane: number;
}

export function FlightTable3D({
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
  quality = "balanced",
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
  quality?: Scene3dQuality;
}) {
  const { game: gameMotion } = usePresentation();
  const actor = snapshot.actor;
  const playerCount = view.planePositionList.length / 4;
  const currentPlayer = view.state & 3;
  const rolled = Boolean(view.state & 4);
  const finished = snapshot.finished;
  const candidates = useMemo(
    () => snapshot.candidates ?? [],
    [snapshot.candidates],
  );
  const rollCandidate = candidates.find(
    (candidate): candidate is Candidate & {
      action: Extract<Action, { type: "fxq-roll" }>;
    } => candidate.action.type === "fxq-roll",
  );
  const moveCandidates = useMemo<MoveActionCandidate[]>(
    () =>
      candidates
        .filter(
          (candidate): candidate is Candidate & {
            action: Extract<Action, { type: "fxq-move" }>;
          } => candidate.action.type === "fxq-move",
        )
        .map((candidate) => ({
          action: candidate.action,
          plane: candidate.action.plane,
        })),
    [candidates],
  );
  const selectablePlanes = useMemo(
    () => new Set(moveCandidates.map((item) => item.plane)),
    [moveCandidates],
  );
  const interactive =
    actor >= 0 &&
    !replay &&
    !pending &&
    !finished &&
    currentPlayer === actor;
  const previews = useMemo(
    () => (actor >= 0 ? flightMovePreviews(view, actor, candidates) : []),
    [view, actor, candidates],
  );
  const previewByPlane = useMemo(() => {
    const map = new Map<number, (typeof previews)[number]>();
    for (const preview of previews) map.set(preview.plane, preview);
    return map;
  }, [previews]);

  const [hoveredPlane, setHoveredPlane] = useState<number | null>(null);
  const [planeAnim, setPlaneAnim] = useState<{ plane: number }[]>([]);
  const [rollAnim, setRollAnim] = useState<{
    token: string;
    value: number;
  } | null>(null);
  const [rollNotice, setRollNotice] = useState<{
    token: string;
    value: number;
  } | null>(null);
  const [overlay, setOverlay] = useState<FlightOverlayLayout>({
    planes: [],
    landings: [],
    checkpoints: [],
    finish: null,
  });
  const [status, setStatus] = useState<FlightSceneStatus>({
    phase: "loading",
  });
  const [attempt, setAttempt] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<FlightScene3D>();
  const previousView = useRef<{ key: string; view: FlightView }>();
  const animate =
    animationActive && !snapshot.paused && !replay && gameMotion !== "reduced";
  const busy = planeAnim.length > 0;

  const activePlane =
    hoveredPlane != null && previewByPlane.has(hoveredPlane)
      ? hoveredPlane
      : previews.length === 1
        ? previews[0].plane
        : null;

  const finishOwner = actor >= 0 ? actor : currentPlayer;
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
            : "选择飞机起飞或移动";

  const activeAction = (plane: number) =>
    moveCandidates.find((item) => item.plane === plane);

  useEffect(() => {
    setHoveredPlane(null);
  }, [snapshot.version, view.state, snapshot.actor]);

  useEffect(() => {
    setRollNotice(null);
  }, [snapshot.room, snapshot.playId, snapshot.actor]);

  useLayoutEffectSafe(() => {
    if (!host.current) return;
    setStatus({ phase: "loading" });
    const current = new FlightScene3D(host.current, {
      quality,
      onStatus: setStatus,
      onOverlay: setOverlay,
    });
    scene.current = current;
    return () => {
      current.destroy();
      scene.current = undefined;
    };
  }, [attempt, quality]);

  useLayoutEffectSafe(() => {
    const current = scene.current;
    if (!current) return;
    const key = `${snapshot.room}:${snapshot.playId ?? ""}:${snapshot.actor}`;
    const before = previousView.current;
    const viewChanged =
      !!before && before.key === key && before.view !== view;
    let animations: FlightPlaneAnimation[] | null = null;
    if (viewChanged) {
      const rolled =
        view.lastDice > 0 && view.lastDice !== before.view.lastDice;
      if (rolled) {
        const token = `${snapshot.version}:${view.lastDice}`;
        setRollNotice({ token, value: view.lastDice });
        window.setTimeout(() => {
          setRollNotice((value) => (value?.token === token ? null : value));
        }, 1800);
        if (animate) {
          setRollAnim({ token, value: view.lastDice });
          window.setTimeout(() => {
            setRollAnim((value) => (value?.token === token ? null : value));
          }, 760);
        }
      } else if (view.lastDice === 0) {
        setRollNotice(null);
      }
      if (animate) {
        const collected: FlightPlaneAnimation[] = [];
        for (let plane = 0; plane < view.planePositionList.length; plane++) {
          const previousPosition = before.view.planePositionList[plane] ?? 0;
          const nextPosition = view.planePositionList[plane] ?? 0;
          if (previousPosition === nextPosition) continue;
          const rawRoute =
            view.lastAirline[0] === plane
              ? [previousPosition, ...view.lastAirline.slice(1), nextPosition]
              : [previousPosition, nextPosition];
          const route: number[] = [];
          for (const value of rawRoute) {
            if (route.at(-1) !== value) route.push(value);
          }
          if (route.length < 2) continue;
          collected.push({
            plane,
            route,
            duration:
              Math.max(420, (route.length - 1) * 210) /
              Math.max(0.25, Math.min(4, animationRate)),
          });
        }
        if (collected.length) {
          animations = collected;
          const observed = collected.map((item) => ({ plane: item.plane }));
          setPlaneAnim(observed);
          const longest = Math.max(...collected.map((item) => item.duration));
          window.setTimeout(() => {
            setPlaneAnim((value) => (value === observed ? [] : value));
          }, longest + 100);
        }
      }
    }
    previousView.current = { key, view };
    current.update({
      view,
      actor,
      playerCount,
      interactive: interactive && !busy,
      motion: animate,
      selectablePlanes: interactive && !busy ? selectablePlanes : new Set(),
      previews,
      activePlane: busy ? null : activePlane,
      finishOwner,
      animation: animations,
      roll: rollAnim ? { value: rollAnim.value, key: rollAnim.token } : null,
    });
  }, [
    view,
    snapshot.version,
    snapshot.room,
    snapshot.playId,
    snapshot.actor,
    actor,
    playerCount,
    interactive,
    busy,
    animate,
    selectablePlanes,
    previews,
    activePlane,
    finishOwner,
    rollAnim,
    animationRate,
    attempt,
  ]);

  // Keep a neighbouring transparent button from catching taps on this plane.
  const targets = [...overlay.planes.filter(p => p.selectable), ...overlay.landings];
  const hitArea = (target: { x: number; y: number }): CSSProperties => {
    const distances = targets
      .map(other => Math.hypot(other.x - target.x, other.y - target.y))
      .filter(distance => distance > 1);
    if (!distances.length) return {};
    const size = Math.max(22, Math.round(Math.min(...distances)));
    return { maxWidth: size, maxHeight: size, minWidth: 0, minHeight: 0 };
  };

  const choosePlane = (plane: number) => {
    if (!interactive || busy) return;
    const item = activeAction(plane);
    if (item) act(item.action);
  };

  return (
    <div
      className="flight-25d flight-3d"
      data-courier={courierArt || undefined}
      data-mode={view.special ? "storm" : "classic"}
      data-turn={currentPlayer === actor && !finished ? "self" : "other"}
      data-finished={finished ? "true" : undefined}
      data-animating={busy || rollAnim ? "true" : undefined}
    >
      <div className="flight-players" aria-label="玩家">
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
                  {attacks > 0 ? `，击落 ${attacks}` : ""}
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
              >
                {courierArt && (
                  <svg width="14" height="14" viewBox="-1.1 -1.1 2.2 2.2">
                    <polygon fill="currentColor" points={squadronMark(color).map(p => `${p.x},${-p.y}`).join(" ")} />
                  </svg>
                )}
              </span>
            </div>
          );
        })}
      </div>

      <FlightSpecialPanel
        boardPreview
        view={view}
        snapshot={snapshot}
        act={act}
        replay={replay}
        playersCollapsed={playersCollapsed}
        onTogglePlayers={onTogglePlayers}
      />

      <div className="flight-board-stage">
        <div ref={host} className="fxq3d-canvas" />
        <div className="fxq3d-vignette" aria-hidden="true" />
        <div className="fxq3d-overlay">
          {overlay.finish && (
            <div
              className="flight-finish-marker fxq3d-finish"
              style={{ left: overlay.finish.x, top: overlay.finish.y }}
              aria-hidden="true"
            >
              <span data-guide-target={actor >= 0 ? "fxq.finish" : undefined} />
            </div>
          )}
          {overlay.checkpoints.map((checkpoint) => (
            <div
              key={checkpoint.position}
              className="flight-checkpoint-marker fxq3d-checkpoint"
              style={{ left: checkpoint.x, top: checkpoint.y }}
              aria-hidden="true"
            >
              <span
                data-guide-target={actor >= 0 ? "fxq.checkpoint" : undefined}
                data-guide-id={checkpoint.position}
              >
              </span>
            </div>
          ))}
          {overlay.planes
            .filter((plane) => plane.selectable && !busy)
            .map((plane) => (
              <button
                key={plane.plane}
                type="button"
                className="fxq3d-plane fxq-selectable-plane"
                style={{
                  ...hitArea(plane),
                  left: plane.x,
                  top: plane.y,
                } as CSSProperties}
                data-active={courierArt && plane.plane === activePlane || undefined}
                data-guide-target="fxq.plane"
                data-guide-id={plane.plane}
                aria-label={`${palettes[plane.color].name}色 ${plane.number} 号飞机，可移动`}
                onClick={() => choosePlane(plane.plane)}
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
              />
            ))}
          {overlay.landings
            .filter(() => !busy)
            .map((landing) => {
              const item = activeAction(landing.plane);
              const summary = flightLandingSummary(landing.preview);
              return (
                <button
                  key={`landing-${landing.plane}`}
                  type="button"
                  className={`fxq3d-landing flight-landing-marker${landing.preview.returned ? " is-returned" : ""}${landing.preview.finish ? " is-finish" : ""}${landing.preview.checkpoint ? " is-checkpoint" : ""}${landing.active ? " is-active" : ""}`}
                  style={{
                    ...hitArea(landing),
                    left: landing.x,
                    top: landing.y,
                  } as CSSProperties}
                  data-guide-target="fxq.landing"
                  data-guide-id={landing.plane}
                  aria-label={`${(landing.plane % 4) + 1} 号飞机落点${summary ? `，${summary}` : ""}`}
                  disabled={!interactive || !item}
                  onClick={() =>
                    item && interactive && !busy && act(item.action)
                  }
                  onMouseEnter={() => setHoveredPlane(landing.plane)}
                  onMouseLeave={() =>
                    setHoveredPlane((value) =>
                      value === landing.plane ? null : value,
                    )
                  }
                  onFocus={() => setHoveredPlane(landing.plane)}
                  onBlur={() =>
                    setHoveredPlane((value) =>
                      value === landing.plane ? null : value,
                    )
                  }
                />
              );
            })}
        </div>
        {status.phase !== "ready" && (
          <div className="fxq3d-status" role="status" aria-live="polite">
            {status.phase === "error" ? (
              <>
                <strong>3D 牌桌无法显示</strong>
                {status.message ? <span>{status.message}</span> : null}
                <div className="fxq3d-status-actions">
                  <button
                    type="button"
                    onClick={() => setAttempt((value) => value + 1)}
                  >
                    重试
                  </button>
                </div>
              </>
            ) : (
              <>
                <span className="native-table-spinner" aria-hidden="true" />
                <strong>正在准备 3D 棋盘…</strong>
              </>
            )}
          </div>
        )}
        <span className="sr-only" role="status" aria-live="polite">
          {rollNotice ? `掷出 ${rollNotice.value} 点` : ""}
        </span>
      </div>

      <div className="text-center flight-actions">
        <div className="flight-action-copy">
          <strong>{winnerText}</strong>
          <span>
            {actor >= 0 && !finished
              ? `你是${palettes[flightPlaneColorIndex(actor * 4, playerCount)].name}色`
              : finished
                ? view.special?.lastEffect
                  ? `本轮${flightWeatherEffect(view.special.lastEffect.weather).label}：${view.special.lastEffect.from} → ${view.special.lastEffect.to} 格`
                  : "对局已结束"
                : "正在观战"}
            {view.lastDice > 0 && !finished ? `，本次 ${view.lastDice} 点` : ""}
          </span>
        </div>
        <div className="flight-roll-wrap">
          <button
            type="button"
            className="primary flight-roll-button"
            data-guide-target="fxq.roll"
            disabled={!rollCandidate || !interactive}
            onClick={() =>
              rollCandidate && interactive && act(rollCandidate.action)
            }
          >
            {rollLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
