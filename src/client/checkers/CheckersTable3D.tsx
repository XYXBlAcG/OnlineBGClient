import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Action, Candidate, CheckersView } from "../../domain/types";
import { checkersTargetCells } from "../../domain/checkers";
import type { GameSnapshot } from "../OriginalGame";
import { AvatarSurface, type AvatarSurfaceProps } from "../AvatarSurface";
import { usePresentation } from "../motion";
import { useLayoutEffectSafe } from "../use-layout-effect";
import type { Scene3dQuality } from "../scene3d/environment";
import { CheckersSpecialPanel } from "./CheckersSpecialPanel";
import {
  CheckersScene3D,
  type CheckersOverlayLayout,
  type CheckersRouteOption,
  type CheckersSceneStatus,
} from "./CheckersScene3D";
import {
  checkersLastOpSentence,
  checkersLastOpVisual,
  checkersRouteLandingLabel,
  checkersRouteOptionLabel,
  checkersRouteTargetTitle,
  checkersRouteTypeShort,
  summarizeCheckersRoute,
} from "./routeHints";
import "./checkers-25d.css";
import "./checkers-3d.css";

interface PlayerPalette {
  base: string;
  light: string;
  dark: string;
  side: string;
}

const palettes: PlayerPalette[] = [
  { base: "rgb(224 72 60)", light: "rgb(255 178 150)", dark: "rgb(120 26 24)", side: "rgb(92 22 20)" },
  { base: "rgb(48 112 226)", light: "rgb(164 210 255)", dark: "rgb(18 48 122)", side: "rgb(15 38 92)" },
  { base: "rgb(222 156 34)", light: "rgb(255 232 152)", dark: "rgb(122 74 10)", side: "rgb(96 58 8)" },
  { base: "rgb(36 158 92)", light: "rgb(154 240 184)", dark: "rgb(10 76 42)", side: "rgb(8 58 32)" },
  { base: "rgb(128 76 216)", light: "rgb(214 188 255)", dark: "rgb(54 26 114)", side: "rgb(42 20 88)" },
  { base: "rgb(232 114 42)", light: "rgb(255 200 140)", dark: "rgb(128 50 12)", side: "rgb(100 40 10)" },
];

interface MoveCandidate {
  candidate: Candidate;
  route: number[];
  key: string;
}

function perspectiveRotation(view: CheckersView, perspective: number) {
  const pos = view.pos[perspective] ?? view.pos[0] ?? 0;
  return (((60 * (3 - pos)) % 360) + 360) % 360;
}

export function CheckersTable3D({
  snapshot,
  view,
  act,
  replay,
  pending,
  animationActive = true,
  animationRate = 1,
  avatar,
  quality = "balanced",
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
  quality?: Scene3dQuality;
  onReplay?: () => void;
}) {
  const { game: gameMotion } = usePresentation();
  const actor = snapshot.actor;
  const interactive =
    actor >= 0 &&
    !view.finish &&
    view.waitFor === actor &&
    !replay &&
    !pending &&
    view.special?.winner == null;
  const perspective = actor >= 0 ? actor : Math.max(0, view.waitFor);
  const rotation = perspectiveRotation(view, perspective);

  const [selectedCell, setSelectedCell] = useState<number | null>(null);
  const [hoveredRoute, setHoveredRoute] = useState<string | null>(null);
  const [hoveredPiece, setHoveredPiece] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [animating, setAnimating] = useState(false);
  const animationTimer = useRef<number>();
  const [overlay, setOverlay] = useState<CheckersOverlayLayout>({
    cells: [],
    pieces: [],
    landings: [],
    steps: [],
    routes: [],
  });
  const [status, setStatus] = useState<CheckersSceneStatus>({
    phase: "loading",
  });
  const [attempt, setAttempt] = useState(0);
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<CheckersScene3D>();
  const previousView = useRef<{ key: string; view: CheckersView }>();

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
  const selectedRoutes = useMemo(
    () => (selectedCell != null ? (routesByStart.get(selectedCell) ?? []) : []),
    [selectedCell, routesByStart],
  );
  const landingRoutes = useMemo(() => {
    const map = new Map<number, MoveCandidate>();
    for (const item of selectedRoutes) {
      const end = item.route.at(-1);
      if (end != null && !map.has(end)) map.set(end, item);
    }
    return [...map.entries()];
  }, [selectedRoutes]);
  const activeRouteKey =
    hoveredRoute && landingRoutes.some(([, item]) => item.key === hoveredRoute)
      ? hoveredRoute
      : (landingRoutes[0]?.[1].key ?? null);
  const routeEntries = useMemo(
    () =>
      landingRoutes.flatMap(([, item]) => {
        const summary = summarizeCheckersRoute(item.route);
        return summary ? [{ key: item.key, item, summary }] : [];
      }),
    [landingRoutes],
  );
  const routeOptions = useMemo<CheckersRouteOption[]>(
    () => landingRoutes.map(([, item]) => ({ key: item.key, route: item.route })),
    [landingRoutes],
  );
  const movableCells = useMemo(
    () => new Set(routesByStart.keys()),
    [routesByStart],
  );
  const motion =
    animationActive && !snapshot.paused && !replay && gameMotion !== "reduced";

  const winners = view.winnerId.map(
    (id) => snapshot.seats[id]?.name ?? `玩家${id + 1}`,
  );
  const turnName =
    snapshot.seats[view.waitFor]?.name ?? `玩家${view.waitFor + 1}`;
  const selectedHint = routeEntries.length
    ? routeEntries.some(({ summary }) => summary.kind === "chain")
      ? "直接点最终落点一次完成连跳；点中间落点会在该处停下"
      : routeEntries.some(({ summary }) => summary.kind === "jump")
        ? "选择落点直接跳跃或移动；可在路线列表比较"
        : "选择落点移动一步；可在路线列表比较"
    : "这枚棋子没有可用路线";
  const hint = view.finish
    ? winners.length
      ? `${winners.join("、")} 获胜`
      : "本局结束"
    : selectedCell != null
      ? selectedHint
      : view.waitFor === actor
        ? moveCandidates.length
          ? "轮到你：选择一枚发光的棋子"
          : "轮到你，但当前没有合法移动"
        : `等待 ${turnName} 行动…`;
  const lastOpSummary = view.lastOp?.route
    ? summarizeCheckersRoute(view.lastOp.route)
    : null;
  const lastOp =
    lastOpSummary && view.lastOp
      ? {
          name:
            snapshot.seats[view.lastOp.playerId]?.name ??
            `玩家${view.lastOp.playerId + 1}`,
          palette:
            palettes[view.lastOp.playerId % palettes.length] ?? palettes[0],
          summary: lastOpSummary,
        }
      : null;

  useEffect(() => {
    setSelectedCell(null);
    setHoveredRoute(null);
    setHoveredPiece(null);
    setNotice("");
  }, [snapshot.version, view.waitFor, view.finish, rotation]);
  useEffect(
    () => () => window.clearTimeout(animationTimer.current),
    [],
  );

  useLayoutEffectSafe(() => {
    if (!host.current) return;
    setStatus({ phase: "loading" });
    const current = new CheckersScene3D(host.current, {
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
    const previous = previousView.current;
    let animation: {
      player: number;
      pieceIndex: number;
      route: number[];
      duration: number;
    } | null = null;
    if (
      motion &&
      previous &&
      previous.key === key &&
      previous.view !== view &&
      !view.finish &&
      view.lastOp?.route &&
      view.lastOp.route.length >= 2
    ) {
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
      if (pieceIndex >= 0) {
        animation = {
          player: playerId,
          pieceIndex,
          route,
          duration:
            Math.max(360, (route.length - 1) * 320) /
            Math.max(0.25, Math.min(4, animationRate)),
        };
      }
    }
    previousView.current = { key, view };
    if (animation) {
      setAnimating(true);
      window.clearTimeout(animationTimer.current);
      animationTimer.current = window.setTimeout(
        () => setAnimating(false),
        animation.duration + 40,
      );
    }
    current.update({
      view,
      actor,
      interactive,
      motion,
      selectedCell,
      hoveredCell: hoveredPiece,
      routes: routeOptions,
      activeRouteKey,
      movableCells,
      lastRoute:
        selectedCell == null && view.lastOp?.route && view.lastOp.route.length > 1
          ? view.lastOp.route
          : null,
      animation,
    });
  }, [
    view,
    snapshot.version,
    snapshot.room,
    snapshot.playId,
    snapshot.actor,
    actor,
    interactive,
    motion,
    selectedCell,
    hoveredPiece,
    routeOptions,
    activeRouteKey,
    movableCells,
    animationRate,
    attempt,
  ]);

  const send = (item: MoveCandidate) => {
    if (!interactive) return;
    act(item.candidate.action);
    setSelectedCell(null);
    setHoveredRoute(null);
    setNotice("");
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

  return (
    <div
      className="checkers-25d checkers-3d"
      data-turn={view.waitFor === actor ? "self" : "other"}
      data-finished={view.finish ? "true" : undefined}
      data-mode={view.special ? "siege" : "classic"}
      data-animating={animating ? "true" : undefined}
    >
      {view.finish && winners.length > 0 && (
        <span className="sr-only" role="status">
          对局胜利：{winners.join("、")} 获得第一名
        </span>
      )}
      <div className="tq3d-stage">
        <div ref={host} className="tq3d-canvas" />
        <div className="tq3d-vignette" aria-hidden="true" />
        <div className="tq3d-overlay">
          {overlay.routes.map((route) => (
            <span
              key={route.routeKey}
              className="tq3d-route-guide"
              style={{
                left: route.x,
                top: route.y,
                width: route.width,
                height: route.height,
              }}
              data-guide-target="tq.route"
              data-guide-id={route.routeKey}
              aria-hidden="true"
            />
          ))}
          {overlay.cells.map((cell) => (
            <span
              key={cell.cell}
              className="tq3d-cell-guide"
              style={{ left: cell.x, top: cell.y }}
              data-guide-target="tq.cell"
              data-guide-id={cell.cell}
              aria-hidden="true"
            />
          ))}
          {overlay.pieces
            .filter((piece) => piece.own || piece.movable)
            .map((piece) => {
              const seat = snapshot.seats[piece.player];
              const label = `${seat?.name ?? `玩家${piece.player + 1}`}的棋子，${piece.movable ? "可以移动" : "不可移动"}${piece.selected ? "，已选中" : ""}`;
              return (
                <button
                  key={piece.key}
                  type="button"
                  className={`tq3d-piece-hit${piece.movable ? " is-movable" : ""}${piece.selected ? " is-selected" : ""}`}
                  style={{ left: piece.x, top: piece.y }}
                  data-guide-target="tq.piece"
                  data-guide-id={piece.cell}
                  data-guide-player={piece.player}
                  aria-label={label}
                  aria-pressed={piece.selected || undefined}
                  disabled={!interactive || !piece.own}
                  onClick={() => choosePiece(piece.cell)}
                  onMouseEnter={() =>
                    piece.own && setHoveredPiece(piece.cell)
                  }
                  onMouseLeave={() =>
                    setHoveredPiece((value) =>
                      value === piece.cell ? null : value,
                    )
                  }
                  onFocus={() => piece.own && setHoveredPiece(piece.cell)}
                  onBlur={() =>
                    setHoveredPiece((value) =>
                      value === piece.cell ? null : value,
                    )
                  }
                />
              );
            })}
          {overlay.steps.map((step) => (
            <span
              key={`${step.routeKey}:${step.step}`}
              className={`tq3d-step${step.active ? " is-active" : ""}`}
              style={{ left: step.x, top: step.y }}
              aria-hidden="true"
            >
              {step.step}
            </span>
          ))}
          {overlay.landings.map((landing) => {
            const item = landingRoutes.find(
              ([end, entry]) => end === landing.cell && entry.key === landing.routeKey,
            )?.[1];
            const summary = item
              ? summarizeCheckersRoute(item.route)
              : null;
            const hop = summary ? summary.kind !== "move" : landing.hop;
            const chain = summary ? summary.kind === "chain" : landing.chain;
            const steps = summary?.steps ?? landing.steps;
            const label = summary
              ? checkersRouteLandingLabel(summary)
              : `移动到 ${landing.cell} 号位（${hop ? "跳跃" : "移动"} ${steps} 步）`;
            return (
              <button
                key={`${landing.routeKey}:${landing.cell}`}
                type="button"
                className={`tq3d-landing${landing.active ? " is-active" : ""}${hop ? " is-hop" : ""}${chain ? " is-chain" : ""}`}
                style={{ left: landing.x, top: landing.y }}
                data-guide-target="tq.landing"
                data-guide-id={landing.cell}
                data-route-kind={summary?.kind}
                data-route-steps={steps}
                aria-label={label}
                disabled={!interactive}
                onClick={() => item && send(item)}
                onMouseEnter={() => setHoveredRoute(landing.routeKey)}
                onMouseLeave={() =>
                  setHoveredRoute((value) =>
                    value === landing.routeKey ? null : value,
                  )
                }
                onFocus={() => setHoveredRoute(landing.routeKey)}
                onBlur={() =>
                  setHoveredRoute((value) =>
                    value === landing.routeKey ? null : value,
                  )
                }
              >
                <span aria-hidden="true">{hop ? "跳" : "落"}</span>
              </button>
            );
          })}
        </div>
        {status.phase !== "ready" && (
          <div className="tq3d-status" role="status" aria-live="polite">
            {status.phase === "error" ? (
              <>
                <strong>3D 牌桌无法显示</strong>
                {status.message ? <span>{status.message}</span> : null}
                <div className="tq3d-status-actions">
                  <button type="button" onClick={() => setAttempt((value) => value + 1)}>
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
      </div>

      <aside className="tq-side">
        <div className="tq-side-heading">
          <div>
            <span className="tq-round">
              <span className="tq-round-mode">
                {view.special ? "据点攻防" : "经典对局"}
              </span>
              <span className="tq-round-number">第 {view.round} 回合</span>
            </span>
            <strong>
              {view.finish
                ? view.winnerId.length
                  ? `${winners.join("、")} 获胜`
                  : "对局结束"
                : view.waitFor === actor
                  ? "轮到你行动"
                  : `等待 ${turnName}`}
            </strong>
          </div>
          <span
            className="tq-turn-dot"
            style={{
              background:
                palettes[
                  (view.waitFor === actor ? actor : view.waitFor) %
                    palettes.length
                ]?.base ?? "rgb(240 190 96)",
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
                      ? `第 ${winnerRank + 1} 名（${view.winnerRound[winnerRank]} 步）`
                      : `归位 ${settled}/${total}`}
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

        {lastOp && (
          <p className="tq-last">
            <span
              className="tq-last-dot"
              style={{
                background: `linear-gradient(155deg, ${lastOp.palette.light}, ${lastOp.palette.base} 55%, ${lastOp.palette.dark})`,
              }}
              aria-hidden="true"
            />
            <span className="tq-last-copy" aria-hidden="true">
              <span className="tq-last-label">上一手</span>
              <strong>
                {checkersLastOpVisual(lastOp.summary, lastOp.name)}
              </strong>
              <em className="tq-last-kind">
                {checkersRouteTypeShort(lastOp.summary)}
              </em>
            </span>
            <span className="sr-only">
              {checkersLastOpSentence(lastOp.summary, lastOp.name)}
            </span>
          </p>
        )}

        {view.special && <CheckersSpecialPanel view={view} />}

        {selectedCell != null && routeEntries.length > 0 && (
          <section className="tq-routes" aria-label="合法路线">
            <div className="tq-routes-head">
              <strong>合法路线</strong>
              <span className="tq-routes-meta">
                <span>起点 {selectedCell} 号位</span>
                <span>{routeEntries.length} 条</span>
              </span>
            </div>
            <div className="tq-route-list">
              {routeEntries.map(({ key, item, summary }) => {
                const active = key === activeRouteKey;
                return (
                  <button
                    key={key}
                    type="button"
                    className={`tq-route-option${active ? " is-active" : ""}`}
                    data-route-key={key}
                    data-route-kind={summary.kind}
                    data-route-steps={summary.steps}
                    aria-pressed={active}
                    aria-label={checkersRouteOptionLabel(summary)}
                    onClick={() => send(item)}
                    onMouseEnter={() => setHoveredRoute(key)}
                    onMouseLeave={() =>
                      setHoveredRoute((value) =>
                        value === key ? null : value,
                      )
                    }
                    onFocus={() => setHoveredRoute(key)}
                    onBlur={() =>
                      setHoveredRoute((value) =>
                        value === key ? null : value,
                      )
                    }
                  >
                    <strong>{checkersRouteTargetTitle(summary)}</strong>
                    <span>{checkersRouteTypeShort(summary)}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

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
