import { useTableSound } from "./use-table-sound";
import { cuePlayer } from "./sound";
import { useGameScale } from "./game-sizing/GameSizing";
import { TableCollection } from "./ui/TableCollection";
import { tableInteractive } from "./game-sizing/table-state";
import { ExpeditionTable } from "./expedition/ExpeditionTable";
import { MinerTable } from "./miner/MinerTable";
import { DominionTable } from "./dominion/DominionTable";
import { GraphwarTable } from "./graphwar/GraphwarTable";
import { SichuanTable } from "./mahjong/SichuanTable";
import { PoolGame } from "./pool/PoolGame";
import { DrawGuessTable } from "./drawguess/DrawGuessTable";
import { FayuTable } from "./fayu/FayuTable";
import { GolfGame } from "./golf/GolfGame";
import type { SceneRenderer } from "./scene3d/environment";
import { FlightSpecialPanel } from "./flight/FlightSpecialPanel";
import { FlightTable } from "./flight/FlightTable";
import { FlightMapViewport } from "./flight/FlightMapViewport";
import { FlightOverlayProvider } from "./flight/FlightWeatherContext";
import { CheckersSpecialPanel } from "./checkers/CheckersSpecialPanel";
import { CheckersTable } from "./checkers/CheckersTable";

import { UnoTable } from "./uno/UnoTable";
import type { MotionPreferences } from "./MotionControls";
import { GameMotionLayer } from "./GameMotionLayer";
import { ddzCombo, ddzSpecial } from "./ddz-table-meta";
import { ddzTrickOwner } from "../domain/ddz";
import { usePresentation } from "./motion";
import { seatAvatar } from "../domain/avatar";
import { GameFeedback } from "./GameFeedback";
import { catanIntent } from "../domain/catan-intent";
import { MapViewport } from "./MapViewport";
import { KtdMapViewport } from "./catan/KtdMapViewport";
import { CatanOverlayContext } from "./catan/CatanOverlayContext";
import { CatanMobileExtras } from "./catan/CatanMobileExtras";
import { useCatanStripAnnotations } from "./catan/useCatanStripAnnotations";
import type { CatanGeometryLike, CatanMapLike } from "./catan/geometry";
import { useSplendorFit } from "./splendor/useSplendorFit";
import { usePoisonAnnotations } from "./poison/usePoisonAnnotations";
import "./ddz/year-print.css";
import { useDdzEnhancements } from "./ddz/useDdzEnhancements";
import { AvatarSurface } from "./AvatarSurface";
import { Interactions } from "./Interactions";
import type { InteractionEvent } from "../domain/social";
import { isDraft } from "./sgs/hero-draft";
import { SgsFeedback } from "./dev/SgsFeedback";
import battleStyles from "./dev/SgsTable.module.css";
import battleType from "./dev/SgsTheme.module.css";
import { HeroDraft } from "./sgs/HeroDraft";
import { HeroSurface } from "./HeroSurface";
import { CardSurface } from "./CardSurface";
import { gameCatalogue } from "../domain/catalogue";
import { Suspense, lazy, memo, useEffect, useMemo, useRef, useState } from "react";

import { UpstreamRuntime } from "../upstream/runtime";
import { ErrorBoundary } from "./ui/ErrorBoundary";
import type { Action } from "../domain/types";
import type { Snapshot } from "../domain/protocol";

const CheckersTable3D = lazy(() =>
  import("./checkers/CheckersTable3D").then((module) => ({
    default: module.CheckersTable3D,
  })),
);
const FlightTable3D = lazy(() =>
  import("./flight/FlightTable3D").then((module) => ({
    default: module.FlightTable3D,
  })),
);

// Keep the comparison on the same live table without changing game state.
const ddzArt = typeof window === "undefined"
  ? null
  : new URLSearchParams(window.location.search).get("artDdz");

export type GameSnapshot = Pick<
  Snapshot,
  | "room"
  | "kind"
  | "actor"
  | "canManage"
  | "version"
  | "seats"
  | "state"
  | "finished"
> &
  Partial<
    Pick<
      Snapshot,
      | "playId"
      | "turnDeadline"
      | "serverTime"
      | "paused"
      | "candidates"
      | "minerPaused"
      | "config"
    >
  > & { minerCanPause?: boolean };
export const OriginalGame = memo(function OriginalGame({
  snapshot,
  pending = false,
  legacyDraft = false,
  legacyBattle = false,
  practiceReset,
  sgsResultActions,
  act,
  end,
  onAutoplay,
  mahjongTools,
  onMinerPause,
  onReplay,
  restart,
  onInteract,
  onPhrase,
  onAvatar,
  motionPreferences,
  onMotion,
  customPhrases,
  replay = false,
  interactions = [],
  animationActive = true,
  animationRate = 1,
  sound = false,
  tableSound = false,
  onInteractionEnd,
  poolRenderer = "auto",
  onPoolRendererChange,
  poolSound = true,
  golfRenderer = "auto",
  golfEnvironment = "coast",

  scene3dQuality = "balanced",
  poolEnvironment = "midnight",
  onGolfRendererChange,
  soundVolume = 0.5,
}: {
  customPhrases?: import("../domain/phrases").PhraseGroup[];
  replay?: boolean;
  motionPreferences?: MotionPreferences;
  onMotion?: (preferences: MotionPreferences) => void;
  onAvatar?: (avatar: string) => void;
  onPhrase?: (text: string) => void;
  interactions?: InteractionEvent[];
  animationActive?: boolean;
  animationRate?: number;
  sound?: boolean;
  tableSound?: boolean;
  onInteractionEnd?: (id: string) => void;
  poolRenderer?: SceneRenderer;
  onPoolRendererChange?: (renderer: SceneRenderer) => void;
  poolSound?: boolean;
  golfRenderer?: import("./scene3d/environment").SceneRenderer;
  golfEnvironment?: import("./scene3d/environment").GolfEnvironment;
  poolEnvironment?: import("./scene3d/environment").PoolEnvironment;
  scene3dQuality?: import("./scene3d/environment").Scene3dQuality;
  onGolfRendererChange?: (
    renderer: import("./scene3d/environment").SceneRenderer,
  ) => void;
  soundVolume?: number;
  snapshot: GameSnapshot;
  pending?: boolean;
  legacyDraft?: boolean;
  legacyBattle?: boolean;
  practiceReset?: () => void;
  sgsResultActions?: React.ReactNode;
  act: (action: Action) => void;
  end: () => void;
  onAutoplay?: (enabled: boolean, index?: number) => void;
  mahjongTools?: HTMLElement | null;
  onMinerPause?: (paused: boolean) => void;
  onReplay?: () => void;
  restart?: () => void;
  onInteract?: (
    target: number,
    kind: import("../domain/social").FreeInteractionKind,
    units?: import("../domain/social").InteractionUnits,
  ) => void;
}) {
  const live = !replay;
  const battle = !legacyBattle && snapshot.state?.kind === "sgs" &&
    [0, 3].includes(snapshot.state.view.stage);
  replay ||= snapshot.actor < 0;
  const interactive = tableInteractive(snapshot, replay);
  const { game: gameMotion } = usePresentation();
  useTableSound(
    snapshot,
    live && tableSound ? soundVolume : 0,
    animationActive && gameMotion !== "reduced",
    animationRate,
  );
  const surface = useRef<HTMLDivElement>(null);
  const [flightPlayersCollapsed, setFlightPlayersCollapsed] = useState(false);
  // 浏览器中跳棋与飞行棋固定使用 3D 牌桌；仅无 DOM 环境（服务端渲染测试）走 2.5D 静态结构。
  const table3d =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function";
  const elementScale = useGameScale(surface, snapshot.kind);
  useEffect(() => {
    setFlightPlayersCollapsed(false);
  }, [snapshot.kind, snapshot.room]);
  useEffect(() => {
    if (typeof document === "undefined" || !document.addEventListener) return;
    const reveal = (event: Event) => {
      const target = (event as CustomEvent<string>).detail;
      if (target === "fxq.players" || target === "fxq.turn")
        setFlightPlayersCollapsed(false);
    };
    document.addEventListener("room-reveal", reveal);
    return () => document.removeEventListener("room-reveal", reveal);
  }, []);
  const runtime = useMemo(() => new UpstreamRuntime(), []);
  const view = useMemo(
    () =>
      snapshot.state &&
      gameCatalogue[snapshot.kind].presentation.kind === "upstream"
        ? structuredClone(snapshot.state.view)
        : null,
    [snapshot.kind, snapshot.state],
  );
  runtime.bridge.readOnly = replay;
  runtime.bridge.skipLegacyMotion =
    battle || gameMotion !== "baseline" || !animationActive;
  runtime.bridge.svgAnimations = (tag) =>
    surface.current?.querySelectorAll<SVGAnimationElement>(tag) || [];
  runtime.bridge.animateSvg = (element) => {
    const mode = gameMotion;
    const animated = animationActive && mode === "baseline";
    const duration =
      mode === "baseline"
        ? parseFloat(element.getAttribute("data-game-duration") || "0.3")
        : 0.24;
    element.setAttribute(
      "dur",
      `${animated ? duration / Math.max(0.25, Math.min(4, animationRate)) : 0.001}s`,
    );
    element.beginElement();
    if (!animated) element.endElement();
  };
  if (snapshot.kind === "ktd")
    runtime.bridge.catanIntent = (previous, next, actor) =>
      catanIntent(previous, next, actor, runtime.load(6634).K8);
  const previousPlayback = useRef({
    gameMotion,
    animationActive,
    animationRate,
  });
  useEffect(() => {
    const previous = previousPlayback.current;
    if (
      previous.gameMotion !== gameMotion ||
      previous.animationActive !== animationActive ||
      previous.animationRate !== animationRate
    ) {
      surface.current
        ?.querySelectorAll<SVGAnimationElement>("animate,animateTransform")
        .forEach((element) => element.endElement());
    }
    previousPlayback.current = { gameMotion, animationActive, animationRate };
  }, [gameMotion, animationActive, animationRate, snapshot.kind]);
  runtime.bridge.feedback = GameFeedback;
  runtime.bridge.mapViewport =
    snapshot.kind === "fxq"
      ? FlightMapViewport
      : snapshot.kind === "ktd"
        ? KtdMapViewport
        : MapViewport;
  runtime.bridge.heroCard = HeroSurface;
  runtime.bridge.trickCard = CardSurface;
  runtime.bridge.avatar = AvatarSurface;
  runtime.bridge.collection = TableCollection;
  const avatarContext = {
    snapshot,
    replay,
    onPhrase,
    onAvatar,
    motionPreferences,
    onMotion,
    customPhrases,
    onInteract: replay ? undefined : onInteract,
  };
  runtime.bridge.avatarContext = avatarContext;
  const dispatch = (action: Action) => {
    if (!interactive) return;
    act(action);
  };
  runtime.bridge.sink = (action) => {
    if (replay) return;
    if ((action as { type: string }).type === "round-restart") restart?.();
    else if (!snapshot.finished) dispatch(action as Action);
  };
  const presentation = gameCatalogue[snapshot.kind].presentation;
  const ddzMeta = (() => {
    if (
      snapshot.kind !== "ddz" ||
      snapshot.state?.kind !== "ddz" ||
      snapshot.seats.length !== 3 ||
      snapshot.state.view.rule === 2
    )
      return null;
    const view = snapshot.state.view;
    const seats = [1, 2, 3];
    const position = Math.max(0, snapshot.actor + 1);
    if (position > 1)
      for (let index = 0; index < seats.length; index++)
        seats[index] = ((position - 1 + index) % seats.length) + 1;
    const role = (seat: number) =>
      view.landlordId === 0
        ? "unknown"
        : view.landlordId === seat
          ? "landlord"
          : "farmer";
    const relativeSeat = (seat: number) =>
      seat === seats[0]
        ? "self"
        : seat === seats[1]
          ? "right"
          : seat === seats[2]
            ? "left"
            : null;
    const turn =
      view.state === 0 || view.isFinish ? null : relativeSeat(view.state);
    const lastCombo =
      !view.isFinish && view.lastCards.length
        ? ddzCombo(view.lastCards)
        : null;
    return {
      phase: view.isFinish
        ? "finish"
        : view.state === 0
          ? "claim"
          : "play",
      left: role(seats[2]),
      right: role(seats[1]),
      self: role(seats[0]),
      turn,
      lastKind: lastCombo?.code ?? null,
      lastLabel: lastCombo?.label ?? null,
      lastOwner: lastCombo ? relativeSeat(ddzTrickOwner(view)) : null,
      result: view.isFinish
        ? view.landlordWin
          ? "landlord"
          : "farmer"
        : null,
    };
  })();
  type DdzJoltState = {
    kind: "bomb" | "rocket" | "spring" | "anti-spring";
    label: string;
    token: number;
  };
  const [ddzJolt, setDdzJolt] = useState<DdzJoltState | null>(null);
  const ddzTracker = useRef<{
    key: string;
    lastCards: number[];
    counts: number[];
    playCounts: [number, number, number];
    finished: boolean;
  } | null>(null);
  useEffect(() => {
    const key = `${snapshot.room}:${snapshot.playId ?? ""}:${snapshot.actor}`;
    if (
      snapshot.kind !== "ddz" ||
      snapshot.state?.kind !== "ddz" ||
      snapshot.seats.length !== 3 ||
      snapshot.state.view.rule === 2 ||
      replay
    ) {
      ddzTracker.current = null;
      return;
    }
    const view = snapshot.state.view;
    const counts = [1, 2, 3].map(
      (seat) => view.playerRestCardCounts[seat] ?? 0,
    );
    const before = ddzTracker.current;
    if (!before || before.key !== key) {
      ddzTracker.current = {
        key,
        lastCards: [...view.lastCards],
        counts,
        playCounts: [0, 0, 0],
        finished: view.isFinish,
      };
      return;
    }
    const cards = [...view.lastCards];
    const newPlay =
      cards.length > 0 &&
      (cards.length !== before.lastCards.length ||
        cards.some((card, index) => card !== before.lastCards[index]));
    const playCounts: [number, number, number] = [...before.playCounts];
    if (view.state === 0) playCounts.fill(0);
    else if (newPlay) {
      const actor = counts.findIndex((n, index) => n < before.counts[index]);
      if (actor >= 0) playCounts[actor] += 1;
    }
    const motionOn =
      animationActive &&
      gameMotion !== "reduced" &&
      !(
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      );
    if (motionOn && !view.isFinish && newPlay) {
      const special = ddzSpecial(cards);
      if (special)
        setDdzJolt({
          kind: special,
          label: special === "rocket" ? "王炸" : "炸弹",
          token: snapshot.version,
        });
    }
    if (motionOn && view.isFinish && !before.finished) {
      if (view.landlordWin && view.landlordId > 0) {
        const farmers = [1, 2, 3].filter((seat) => seat !== view.landlordId);
        if (farmers.every((seat) => playCounts[seat - 1] === 0))
          setDdzJolt({
            kind: "spring",
            label: "春天",
            token: snapshot.version,
          });
      } else if (
        !view.landlordWin &&
        view.landlordId > 0 &&
        playCounts[view.landlordId - 1] <= 1
      ) {
        setDdzJolt({
          kind: "anti-spring",
          label: "反春",
          token: snapshot.version,
        });
      }
    }
    ddzTracker.current = {
      key,
      lastCards: cards,
      counts,
      playCounts,
      finished: view.isFinish,
    };
  }, [snapshot, replay, animationActive, gameMotion]);
  useEffect(() => {
    if (!ddzJolt) return;
    const timer = window.setTimeout(() => setDdzJolt(null), 820);
    return () => window.clearTimeout(timer);
  }, [ddzJolt]);
  useEffect(() => {
    if (
      !live ||
      replay ||
      !tableSound ||
      soundVolume <= 0 ||
      snapshot.kind !== "ddz" ||
      snapshot.paused
    )
      return;
    const element = surface.current;
    if (!element) return;
    const handleClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest(
        ".table-hand-region .mx-4 > button, .table-hand-region .text-center.mt-4 > button",
      );
      if (!button || (button as HTMLButtonElement).disabled) return;
      void cuePlayer.unlock().catch(() => {});
      cuePlayer.contacts(
        [{ kind: "click", ms: 0, level: 0.58, pan: 0 }],
        soundVolume,
        1,
      );
    };
    element.addEventListener("click", handleClick, true);
    return () => element.removeEventListener("click", handleClick, true);
  }, [live, replay, tableSound, soundVolume, snapshot.kind, snapshot.paused]);
  const ddzClaiming =
    snapshot.kind === "ddz" &&
    snapshot.state?.kind === "ddz" &&
    snapshot.seats.length === 3 &&
    snapshot.state.view.rule !== 2 &&
    snapshot.state.view.state === 0 &&
    snapshot.state.view.playerRestCardCounts[1] === 17 &&
    snapshot.state.view.playerRestCardCounts[2] === 17;
  useEffect(() => {
    if (
      !ddzClaiming ||
      !live ||
      replay ||
      !tableSound ||
      soundVolume <= 0 ||
      snapshot.paused
    )
      return;
    const timers = [1000, 2000, 3000].map((ms, index) =>
      window.setTimeout(() => {
        cuePlayer.contacts(
          [{ kind: "tick", ms: 0, level: index === 2 ? 0.62 : 0.42, pan: 0 }],
          soundVolume,
          1,
        );
      }, ms),
    );
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [
    ddzClaiming,
    live,
    replay,
    tableSound,
    soundVolume,
    snapshot.paused,
    snapshot.room,
    snapshot.playId,
    snapshot.version,
  ]);
  const flightOverlay =
    snapshot.kind === "fxq" && snapshot.state?.kind === "fxq"
      ? {
          view: snapshot.state.view,
          actor: snapshot.actor,
          candidates: snapshot.candidates ?? [],
        }
      : null;
  const drafting = !legacyDraft && isDraft(snapshot);
  const Game =
    !drafting && presentation.kind === "upstream"
      ? runtime.load(presentation.module).default
      : null;
  const events = runtime.load(5982).Z;
  const room = {
    position: Math.max(0, snapshot.actor + 1),
    owner: replay ? 0 : snapshot.canManage ? snapshot.actor + 1 : 1,
    playerList: snapshot.seats.map((seat) => ({
      name: seat.name,
      emoji: seatAvatar(seat),
      source: 0,
      imgUrl: "",
      offline: !seat.online,
      offlineTime: Date.now(),
      state: 0,
      stateTime: 0,
    })),
  };
  const game = Game ? (
    <Game
      key={`${snapshot.kind}:${snapshot.actor}`}
      onReplay={onReplay}
      view={view}
      room={room}
      game={{ version: snapshot.version, data: new Uint8Array() }}
      send={(event: number) => {
        if (!replay && event === events.OwnerExitGame) end();
      }}
    />
  ) : null;
  const ktdView =
    snapshot.kind === "ktd" && snapshot.state?.kind === "ktd"
      ? snapshot.state.view
      : null;
  const dyView =
    snapshot.kind === "dy" && snapshot.state?.kind === "dy"
      ? snapshot.state.view
      : null;
  const ddzView =
    snapshot.kind === "ddz" && snapshot.state?.kind === "ddz"
      ? snapshot.state.view
      : null;
  const catanOverlay = (() => {
    if (!ktdView) return null;
    const maps = runtime.load(9796).ZP as Record<number, CatanMapLike>;
    const map = maps?.[ktdView.mapId ?? 0];
    if (!map) return null;
    return {
      map,
      geometry: runtime.load(6912) as CatanGeometryLike,
      candidates: snapshot.candidates ?? [],
      interactive,
      onAction: dispatch,
    };
  })();
  const catanResources =
    ktdView && snapshot.actor >= 0
      ? (ktdView.playerData[snapshot.actor]?.resources ?? [0, 0, 0, 0, 0])
      : [0, 0, 0, 0, 0];
  const catanSelecting = Boolean(
    ktdView &&
      (snapshot.candidates?.some((candidate) => {
        const action = candidate.action as {
          type?: string;
          move?: { kind?: string };
        };
        return (
          action.type === "ktd-action" &&
          ["discard", "respond", "robber"].includes(action.move?.kind ?? "")
        );
      }) ||
        ktdView.exchangeData),
  );
  const ddzActive = Boolean(
    ddzMeta && ddzView && snapshot.actor >= 0 && !ddzView.isFinish,
  );
  const ddzRemaining =
    ddzView && snapshot.actor >= 0
      ? (ddzView.playerRestCardCounts[snapshot.actor + 1] ?? 0)
      : 0;
  useSplendorFit(
    surface,
    snapshot.kind === "ccbs" && snapshot.state?.kind === "ccbs",
    snapshot.room,
    snapshot.playId,
  );
  usePoisonAnnotations(
    surface,
    Boolean(dyView),
    dyView,
    snapshot.room,
    snapshot.playId,
    snapshot.version,
  );
  useDdzEnhancements(
    surface,
    ddzActive,
    ddzView,
    snapshot.actor,
    ddzMeta?.self ?? null,
    ddzRemaining,
    snapshot.room,
    snapshot.playId,
    snapshot.version,
    !replay && !snapshot.paused && !ddzClaiming,
  );
  useCatanStripAnnotations(
    surface,
    Boolean(ktdView) && !replay,
    ktdView?.playerData,
    snapshot.room,
    snapshot.playId,
  );
  const content = (
    <div
      ref={surface}
      className="original-game"
      style={
        {
          zoom: elementScale,
          ...(ddzMeta?.lastLabel
            ? { "--ddz-combo": JSON.stringify(ddzMeta.lastLabel) }
            : {}),
        } as React.CSSProperties
      }
      data-element-scale={elementScale}
      data-motion-scope="game"
      data-game-motion={animationActive ? gameMotion : "reduced"}
      data-game={snapshot.kind}
      data-ddz-art={ddzMeta && ddzArt !== "classic"
        ? ddzArt === "cards" ? "cards" : "portraits"
        : undefined}
      data-ddz-print-preview={ddzMeta && (ddzArt === "portraits" || ddzArt === "cards") ? "" : undefined}
      data-ddz-phase={ddzMeta?.phase}
      data-ddz-left={ddzMeta?.left}
      data-ddz-right={ddzMeta?.right}
      data-ddz-self={ddzMeta?.self}
      data-ddz-turn={ddzMeta?.turn ?? undefined}
      data-ddz-last={ddzMeta?.lastKind ?? undefined}
      data-ddz-last-owner={ddzMeta?.lastOwner ?? undefined}
      data-ddz-result={ddzMeta?.result ?? undefined}
      data-draw-mode={
        snapshot.kind === "drawguess"
          ? (snapshot.config?.drawguess.mode ?? "classic")
          : undefined
      }
      data-flight-players={
        snapshot.kind === "fxq"
          ? flightPlayersCollapsed
            ? "collapsed"
            : "expanded"
          : undefined
      }
      data-renderer={!drafting && presentation.kind === "upstream" ? "upstream" : "client"}
      data-paused={snapshot.paused ? "true" : undefined}
      data-game-version={snapshot.version}
      onKeyDown={(event) => {
        if (
          !["ArrowLeft", "ArrowRight"].includes(event.key) ||
          !(event.target instanceof HTMLElement) ||
          event.target.closest("input,textarea,select,[contenteditable=true]")
        )
          return;
        const controls = [
          ...event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled),[role=button][tabindex="0"]',
          ),
        ].filter((element) => element.getClientRects().length);
        const index = controls.indexOf(event.target);
        if (index < 0) return;
        const next =
          controls[
            (index + (event.key === "ArrowRight" ? 1 : controls.length - 1)) %
              controls.length
          ];
        if (next) {
          event.preventDefault();
          next.focus();
        }
      }}
    >
      <ErrorBoundary
        key={`${snapshot.room}:${snapshot.kind}:${snapshot.actor}`}
        scope="game"
      >
        {drafting ? (
          <HeroDraft
            key={`${snapshot.room}:${snapshot.playId}:${snapshot.actor}:${snapshot.state?.kind === "sgs" && snapshot.state.view.stage}`}
            snapshot={snapshot}
            act={dispatch}
            interactive={interactive}
            pending={pending}
            avatar={avatarContext}
          />
        ) : snapshot.kind === "fxq" && snapshot.state?.kind === "fxq" ? (
          table3d ? (
            <Suspense
              fallback={
                <div className="table-3d-loading" role="status">
                  正在加载 3D 牌桌…
                </div>
              }
            >
              <FlightTable3D
                snapshot={snapshot}
                view={snapshot.state.view}
                act={dispatch}
                replay={replay}
                pending={pending}
                animationActive={animationActive}
                animationRate={animationRate}
                avatar={avatarContext}
                quality={scene3dQuality}
                playersCollapsed={flightPlayersCollapsed}
                onTogglePlayers={() =>
                  setFlightPlayersCollapsed((value) => !value)
                }
              />
            </Suspense>
          ) : (
            <FlightTable
              snapshot={snapshot}
              view={snapshot.state.view}
              act={dispatch}
              replay={replay}
              pending={pending}
              animationActive={animationActive}
              animationRate={animationRate}
              avatar={avatarContext}
              playersCollapsed={flightPlayersCollapsed}
              onTogglePlayers={() =>
                setFlightPlayersCollapsed((value) => !value)
              }
            />
          )
        ) : snapshot.kind === "tq" && snapshot.state?.kind === "tq" ? (
          table3d ? (
            <Suspense
              fallback={
                <div className="table-3d-loading" role="status">
                  正在加载 3D 牌桌…
                </div>
              }
            >
              <CheckersTable3D
                snapshot={snapshot}
                view={snapshot.state.view}
                act={dispatch}
                replay={replay}
                pending={pending}
                animationActive={animationActive}
                animationRate={animationRate}
                avatar={avatarContext}
                quality={scene3dQuality}
                onReplay={onReplay}
              />
            </Suspense>
          ) : (
            <CheckersTable
              snapshot={snapshot}
              view={snapshot.state.view}
              act={dispatch}
              replay={replay}
              pending={pending}
              animationActive={animationActive}
              animationRate={animationRate}
              avatar={avatarContext}
              onReplay={onReplay}
            />
          )
        ) : presentation.kind === "expedition" &&
        snapshot.state?.kind === "expedition" ? (
          <ExpeditionTable
            onAutoplay={onAutoplay}
            snapshot={snapshot}
            act={dispatch}
            replay={replay}
            avatar={avatarContext}
            pending={pending}
          />
        ) : presentation.kind === "miner" &&
          snapshot.state?.kind === "miner" ? (
          <MinerTable
            onPause={onMinerPause}
            volume={sound ? soundVolume : 0}
            snapshot={snapshot}
            act={dispatch}
            replay={replay}
            pending={pending}
          />
        ) : presentation.kind === "dominion" &&
          snapshot.state?.kind === "dominion" ? (
          <DominionTable
            snapshot={snapshot}
            act={dispatch}
            replay={replay}
            avatar={avatarContext}
            pending={pending}
          />
        ) : presentation.kind === "graphwar" &&
          snapshot.state?.kind === "graphwar" ? (
          <GraphwarTable
            view={snapshot.state.view}
            snapshot={snapshot}
            act={dispatch}
            replay={replay}
            avatar={avatarContext}
            pending={pending}
            animationActive={animationActive}
            animationRate={animationRate}
          />
        ) : presentation.kind === "sichuan" ? (
          <SichuanTable
            snapshot={snapshot}
            act={dispatch}
            animationRate={animationRate}
            motion={animationActive ? gameMotion : "reduced"}
            replay={replay}
            onAutoplay={onAutoplay}
            toolbar={mahjongTools}
            avatar={avatarContext}
          />
        ) : presentation.kind === "pool" && snapshot.state?.kind === "pool" ? (
          <PoolGame
            view={snapshot.state.view}
            actor={snapshot.actor}
            act={dispatch}
            replay={replay}
            pending={pending}
            turnDeadline={snapshot.turnDeadline}
            serverTime={snapshot.serverTime}
            paused={snapshot.paused}
            renderer={poolRenderer}
            onRendererChange={onPoolRendererChange}
            soundEnabled={poolSound}
            soundVolume={soundVolume}
            environment={poolEnvironment}
            quality={scene3dQuality}
          />
        ) : snapshot.state?.kind === "drawguess" && snapshot.state.mode === "fayu" ? (
          <FayuTable
            view={snapshot.state.view}
            snapshot={snapshot}
            act={dispatch}
            control={live && snapshot.canManage && snapshot.actor === snapshot.state.view.host ? act : undefined}
            pending={pending}
            replay={replay}
          />
        ) : snapshot.state?.kind === "drawguess" ? (
          <DrawGuessTable key={`${snapshot.room}:${snapshot.playId}:${snapshot.actor}`} view={snapshot.state.view} snapshot={snapshot} act={dispatch} pending={pending} replay={replay} />
        ) : snapshot.state?.kind === "golf" ? (
          <GolfGame
            key={snapshot.state.view.hole}
            view={snapshot.state.view}
            snapshot={snapshot}
            act={dispatch}
            pending={pending}
            replay={replay}
            animate={animationActive && gameMotion !== "reduced"}
            rate={animationRate}
            renderer={golfRenderer}
            environment={golfEnvironment}
            quality={scene3dQuality}
            onRendererChange={onGolfRendererChange}
          />
        ) : presentation.kind === "uno" && snapshot.state?.kind === "uno" ? (
          <UnoTable
            key={`${snapshot.room}:${snapshot.playId}:${snapshot.actor}`}
            snapshot={snapshot}
            view={snapshot.state.view}
            act={dispatch}
            interactive={interactive && !pending}
            pending={pending}
            avatar={avatarContext}
          />
        ) : Game ? (
          <>
            {ktdView && (
              <CatanMobileExtras
                resources={catanResources}
                selecting={catanSelecting}
              />
            )}
            {snapshot.kind === "fxq" && snapshot.state?.kind === "fxq" && (
              <FlightSpecialPanel
                view={snapshot.state.view}
                snapshot={snapshot}
                act={dispatch}
                replay={replay}
                playersCollapsed={flightPlayersCollapsed}
                onTogglePlayers={() =>
                  setFlightPlayersCollapsed((value) => !value)
                }
              />
            )}
            {snapshot.kind === "tq" && snapshot.state?.kind === "tq" && (
              <CheckersSpecialPanel view={snapshot.state.view} />
            )}
            {game && flightOverlay ? (
              <FlightOverlayProvider value={flightOverlay}>
                {game}
              </FlightOverlayProvider>
            ) : game && catanOverlay ? (
              <CatanOverlayContext.Provider value={catanOverlay}>
                {game}
              </CatanOverlayContext.Provider>
            ) : (
              game
            )}
          </>
        ) : null}
        {battle && (
          <SgsFeedback
            key={`${snapshot.room}:${snapshot.playId}:${snapshot.actor}`}
            snapshot={snapshot}
            onReset={practiceReset}
            actions={sgsResultActions}
            readOnly={replay}
            playback={!live}
            active={animationActive && !snapshot.paused && gameMotion !== "reduced"}
            rate={animationRate}
          />
        )}
        {ddzJolt && (
          <div
            key={ddzJolt.token}
            className="ddz-jolt"
            data-kind={ddzJolt.kind}
            aria-hidden="true"
          >
            <span>{ddzJolt.label}</span>
          </div>
        )}
        <GameMotionLayer
          snapshot={snapshot}
          active={animationActive && !battle && !drafting && snapshot.kind !== "scmj"}
          rate={animationRate}
        />
        {!replay && onInteractionEnd && (
          <Interactions
            key={`${snapshot.room}:${snapshot.kind}`}
            events={interactions}
            motion={gameMotion !== "reduced"}
            enhanced={gameMotion === "enhanced"}
            sound={sound}
            onEnd={onInteractionEnd}
          />
        )}
      </ErrorBoundary>
    </div>
  );
  return battle ? (
    <div
      className={`${battleType.type} ${battleStyles.ink} ${battleStyles.battle}`}
      data-seats={snapshot.seats.length}
      data-viewer={snapshot.actor < 0 ? "watch" : "player"}
    >
      {content}
    </div>
  ) : content;
});
