import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
} from "react";
import type { Action } from "../../domain/types";
import { golfFrameMs } from "../../domain/golf/physics";
import { golfTotal } from "../../domain/golf/rules";
import type { GolfPoint, GolfPutt, GolfState } from "../../domain/golf/types";
import type { GameSnapshot } from "../OriginalGame";
import { aimFromPointer } from "../pool/aim";
import { useTurnClock } from "../use-turn-clock";
import { useMobile, useMediaQuery } from "../use-mobile";
import { Button, Slider } from "../ui/Controls";
import { GolfScene3D, type GolfSceneInputMode, type GolfSceneStatus } from "./render3d/GolfScene3D";
import type { GolfEnvironment } from "../scene3d/environment";
import { golfLeadSummary } from "./hud";
import {
  GOLF_MIN_POWER,
  golfDemoEndPoint,
  golfDemoSeen,
  golfPointerIntent,
  golfPullCanShoot,
  golfPullFrom,
  golfPullLabel,
  golfPullPhase,
  golfTapAim,
  markGolfDemoSeen,
} from "./interaction";
import "../ui/party-games.css";
import "./golf-3d.css";

const ballColors = ["#f9faed", "#eda547", "#80bcee", "#f17494", "#bd9af4", "#b3dd59"];
const flatAngle = (radians: number) => Math.atan2(Math.sin(radians), Math.cos(radians));

type Gesture =
  | { kind: "pull"; pointerId: number; start: GolfPoint; latched: boolean }
  | { kind: "orbit"; pointerId: number; x: number; y: number; startX: number; startY: number };
type PullSnapshot = { aim: number; power: number; distance: number; moved: number };
type BallHud = { x: number; y: number; angle: number };

export function GolfTable3D({
  view,
  snapshot,
  act,
  replay,
  pending,
  animate,
  rate,
  environment,
  quality = "balanced",
  onRendererToggle,
  onUnavailable,
}: {
  view: GolfState["view"];
  snapshot: GameSnapshot;
  act: (action: Action) => void;
  replay: boolean;
  pending: boolean;
  animate: boolean;
  rate: number;
  environment: GolfEnvironment;
  quality?: import("../scene3d/environment").Scene3dQuality;
  onRendererToggle: () => void;
  onUnavailable: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const mobile = useMobile();
  const compact = useMediaQuery("(max-height: 560px)");
  const immersive = mobile || compact;
  const toolsId = useId();
  const scene = useRef<GolfScene3D>();
  const [status, setStatus] = useState<GolfSceneStatus>({ phase: "loading" });
  const [followBall, setFollowBall] = useState(false);
  const [cameraMode, setCameraMode] = useState<GolfSceneInputMode>("aim");
  const [toolsOpen, setToolsOpen] = useState(false);
  const [aim, setAim] = useState(() => {
    const me = view.players[snapshot.actor];
    return me ? (aimFromPointer(me.position, view.courses[view.hole]!.cup, 0) ?? 0) : 0;
  });
  const [power, setPower] = useState(0.42);
  const [pull, setPull] = useState<PullSnapshot>();
  const [pullLatched, setPullLatched] = useState(false);
  const [gestureKind, setGestureKind] = useState<"pull" | "orbit" | null>(null);
  const [demoDone, setDemoDone] = useState(() => golfDemoSeen());
  const [coarsePointer, setCoarsePointer] = useState(false);
  const demoDoneRef = useRef(demoDone);
  const [ballHud, setBallHud] = useState<BallHud | null>(null);
  const [moving, setMoving] = useState<Record<number, GolfPoint>>({});
  const gesture = useRef<Gesture | null>(null);
  const shots = useRef(new Map<number, { shot: NonNullable<ReturnType<() => GolfState["view"]["players"][number]["lastShot"]>>; time: number }>());
  const lastStrokes = useRef(view.players.map((player) => player.strokes));
  const raf = useRef(0);
  const rateRef = useRef(rate);
  rateRef.current = rate;
  const course = view.courses[view.hole]!;
  const actor = snapshot.actor;
  const me = view.players[actor];
  const seated = !replay && !!me;
  const interactive = !replay && !pending && !snapshot.paused && !!me;
  const nextIn = useTurnClock(snapshot.turnDeadline, snapshot.serverTime, !!snapshot.paused);
  const ready = view.phase === "putting" && seated && !me.sunk && me.strokes < (view.strokeCap ?? Infinity);
  const canPutt = ready && interactive && moving[actor] === undefined;
  const movementKey = view.players.map(({ strokes }) => strokes).join(":");
  const summaryActor = actor >= 0 && view.players[actor] ? actor : 0;
  const summary = golfLeadSummary(view.players, summaryActor, view.phase);
  const totals = view.players.map(golfTotal);
  const best = Math.min(...totals);
  const summaryName =
    seated && actor === summaryActor
      ? "你"
      : snapshot.seats[summaryActor]?.name || `玩家 ${summaryActor + 1}`;
  const vector = pull ?? { aim, power };
  const directionDeg = Math.round((vector.aim * 180) / Math.PI);
  const powerPercent = Math.max(4, Math.round(vector.power * 100));
  const pullPhase = pull
    ? golfPullPhase({
        power: pull.power,
        distance: pull.distance,
        moved: pull.moved,
        latched: pullLatched,
      })
    : null;
  const pullLabel = pullPhase
    ? golfPullLabel(pullPhase, powerPercent, pullLatched)
    : "";
  const demoActive =
    coarsePointer && !demoDone && canPutt && !!me && status.phase === "ready";
  const showDemo = demoActive && !!ballHud;

  const dismissDemo = useCallback(() => {
    if (demoDoneRef.current) return;
    demoDoneRef.current = true;
    markGolfDemoSeen();
    setDemoDone(true);
  }, []);

  const initialHole = useRef({ course, hole: view.hole });
  initialHole.current = { course, hole: view.hole };

  useLayoutEffect(() => {
    if (!host.current) return;
    const current = new GolfScene3D(
      host.current,
      environment,
      initialHole.current.course,
      setStatus,
      quality,
      initialHole.current.hole,
    );
    scene.current = current;
    return () => {
      current.dispose();
      scene.current = undefined;
    };
  }, [environment, quality]);

  useEffect(() => {
    if (status.phase === "error") onUnavailable();
  }, [status.phase, onUnavailable]);

  useEffect(() => {
    if (!canPutt) return;
    const reset = (event: KeyboardEvent) => {
      if (event.key !== "r" && event.key !== "R") return;
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      event.preventDefault();
      dismissDemo();
      act({ type: "golf-reset", hole: view.hole });
    };
    window.addEventListener("keydown", reset);
    return () => window.removeEventListener("keydown", reset);
  }, [act, canPutt, dismissDemo, view.hole]);

  useEffect(() => {
    scene.current?.update(view, moving, summaryActor);
  }, [environment, moving, quality, summaryActor, view]);

  useEffect(() => {
    scene.current?.setInputMode(cameraMode);
  }, [cameraMode, environment, quality]);
  useEffect(() => {
    scene.current?.setAppReduced(!animate);
  }, [animate, environment, quality]);
  useEffect(() => {
    scene.current?.focusBall(followBall ? moving[actor] ?? me?.position ?? view.players[0]?.position ?? null : null);
  }, [followBall, moving, actor, me?.position, view.players, environment, quality]);

  useEffect(() => {
    scene.current?.setAim(me?.position ?? null, vector.aim, vector.power, canPutt || !!pull);
  }, [vector.aim, vector.power, canPutt, pull, me?.position, environment, quality]);

  useEffect(() => {
    if (canPutt) return;
    if (!gesture.current) return;
    gesture.current = null;
    setGestureKind(null);
    setPull(undefined);
    setPullLatched(false);
  }, [canPutt]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const active = gesture.current;
      if (active?.kind !== "pull") return;
      event.preventDefault();
      active.latched = true;
      setPullLatched(true);
    };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function")
      return;
    const media = window.matchMedia("(pointer: coarse)");
    const update = () => setCoarsePointer(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);

  useEffect(() => {
    if (!demoActive || typeof window === "undefined") return;
    const dismiss = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      dismissDemo();
    };
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [demoActive, dismissDemo]);

  useEffect(() => {
    if (!demoActive || typeof requestAnimationFrame !== "function") return;
    let frame = 0;
    let alive = true;
    const update = () => {
      if (!alive) return;
      const point = moving[actor] ?? me?.position ?? null;
      let next: BallHud | null = null;
      if (point) {
        const origin = scene.current?.projectPoint(point);
        const end = scene.current?.projectPoint(golfDemoEndPoint(point, aim));
        if (origin) {
          const angle = end ? Math.atan2(end.y - origin.y, end.x - origin.x) : 0;
          next = { x: origin.x, y: origin.y, angle };
        }
      }
      setBallHud((previous) => {
        if (!next) return previous ? null : previous;
        if (
          previous &&
          Math.abs(previous.x - next.x) < 0.5 &&
          Math.abs(previous.y - next.y) < 0.5 &&
          Math.abs(previous.angle - next.angle) < 0.01
        )
          return previous;
        return next;
      });
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
    };
  }, [actor, aim, demoActive, environment, me, moving, quality]);

  useEffect(() => () => {
    gesture.current = null;
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const blur = () => {
      if (!gesture.current) return;
      gesture.current = null;
      setGestureKind(null);
      setPull(undefined);
      setPullLatched(false);
    };
    window.addEventListener("blur", blur);
    return () => window.removeEventListener("blur", blur);
  }, []);

  useLayoutEffect(() => {
    const refreshed = view.players.map(({ strokes }) => strokes);
    if (animate) {
      for (const [index, player] of view.players.entries()) {
        if (player.strokes < lastStrokes.current[index]) shots.current.delete(index);
        if (player.strokes <= lastStrokes.current[index] || !player.lastShot) continue;
        shots.current.set(index, { shot: player.lastShot, time: 0 });
      }
    } else shots.current.clear();
    lastStrokes.current = refreshed;
    const first: Record<number, GolfPoint> = {};
    for (const [index, item] of shots.current)
      first[index] = item.shot.frames[Math.floor(item.time / golfFrameMs)];
    setMoving(first);
    if (!shots.current.size || !animate) return;
    let before = performance.now();
    const tick = (now: number) => {
      const positions: Record<number, GolfPoint> = {};
      for (const [index, item] of shots.current) {
        item.time += Math.max(0, now - before) * rateRef.current;
        const fraction = item.time / golfFrameMs;
        const frame = Math.floor(fraction);
        const start = item.shot.frames[frame];
        const next = item.shot.frames[frame + 1];
        if (!start || !next) {
          shots.current.delete(index);
          continue;
        }
        positions[index] = {
          x: start.x + (next.x - start.x) * (fraction - frame),
          y: start.y + (next.y - start.y) * (fraction - frame),
        };
      }
      setMoving(positions);
      before = now;
      if (shots.current.size) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [movementKey, animate]);

  function point(event: PointerEvent<HTMLDivElement>): GolfPoint | null {
    return scene.current?.groundPoint(event.clientX, event.clientY) ?? null;
  }
  function clearGesture() {
    gesture.current = null;
    setGestureKind(null);
  }
  function shoot(angle: number, strength: number) {
    if (!canPutt || !me || strength < GOLF_MIN_POWER) return;
    dismissDemo();
    const action: GolfPutt = {
      type: "golf-putt",
      hole: view.hole,
      previousStrokes: me.strokes,
      aim: flatAngle(angle),
      power: strength,
    };
    act(action);
  }
  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    dismissDemo();
    if (event.button !== 0 || gesture.current) return;
    const cursor = point(event);
    const intent = golfPointerIntent({
      cameraMode,
      canPutt,
      cursor,
      ball: me?.position ?? null,
    });
    if (intent === "ignore") return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    if (intent === "pull" && cursor && me) {
      gesture.current = {
        kind: "pull",
        pointerId: event.pointerId,
        start: cursor,
        latched: false,
      };
      setGestureKind("pull");
      setPullLatched(false);
      setPull({
        aim,
        power: 0,
        distance: Math.hypot(cursor.x - me.position.x, cursor.y - me.position.y),
        moved: 0,
      });
      return;
    }
    gesture.current = {
      kind: "orbit",
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
    };
    setGestureKind("orbit");
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    if (active.kind === "orbit") {
      const dx = event.clientX - active.x;
      const dy = event.clientY - active.y;
      if (!dx && !dy) return;
      active.x = event.clientX;
      active.y = event.clientY;
      scene.current?.orbitBy(dx, dy);
      return;
    }
    if (active.latched || !me) return;
    const cursor = point(event);
    if (!cursor) return;
    const shot = golfPullFrom(cursor, me.position, course, aim);
    setPull({
      ...shot,
      distance: Math.hypot(cursor.x - me.position.x, cursor.y - me.position.y),
      moved: Math.hypot(cursor.x - active.start.x, cursor.y - active.start.y),
    });
  }
  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    clearGesture();
    if (active.kind === "orbit") {
      const movedPx = Math.hypot(
        event.clientX - active.startX,
        event.clientY - active.startY,
      );
      const angle = golfTapAim({
        cursor: point(event),
        ball: me?.position ?? null,
        movedPx,
        canPutt,
      });
      if (angle !== null) setAim(angle);
      return;
    }
    const cursor = point(event);
    const latched = active.latched;
    setPull(undefined);
    setPullLatched(false);
    if (latched || !cursor || !me || !canPutt) return;
    const shot = golfPullFrom(cursor, me.position, course, aim);
    const distance = Math.hypot(cursor.x - me.position.x, cursor.y - me.position.y);
    const moved = Math.hypot(cursor.x - active.start.x, cursor.y - active.start.y);
    if (!golfPullCanShoot({ power: shot.power, distance, moved, latched })) return;
    setAim(shot.aim);
    setPower(shot.power);
    shoot(shot.aim, shot.power);
  }
  function onPointerEnd(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    clearGesture();
    if (active.kind === "pull") {
      setPull(undefined);
      setPullLatched(false);
    }
  }

  const statusTags = (
    <>
      {me?.lastShot?.water && !moving[actor] && <strong role="status">落水罚一杆</strong>}
      {me?.sunk && !moving[actor] && <strong role="status">已进洞</strong>}
    </>
  );
  const cameraTools = (
    <>
      <Button type="button" aria-pressed={cameraMode === "orbit"} onClick={() => { setCameraMode(cameraMode === "aim" ? "orbit" : "aim"); setToolsOpen(false); }}>
        {cameraMode === "aim" ? "转动视角" : "击球视角"}
      </Button>
      <Button type="button" aria-pressed={followBall} onClick={() => { setFollowBall((value) => !value); setToolsOpen(false); }}>{followBall ? "全景" : "跟球"}</Button>
      <Button type="button" onClick={() => { setFollowBall(false); scene.current?.resetCamera(); setToolsOpen(false); }}>视角复位</Button>
      <Button type="button" disabled={!canPutt} onClick={() => { act({ type: "golf-reset", hole: view.hole }); setToolsOpen(false); }}>{mobile ? "重置球位" : "重置球位 R"}</Button>
      <Button type="button" aria-label="切换到 2D 渲染" onClick={() => { setToolsOpen(false); onRendererToggle(); }}>2D</Button>
    </>
  );
  const miniScore = summary ? (
    <div
      className="golf-mini-score"
      role="group"
      aria-label={`计分：${summaryName}，${summary.strokes} 杆，${summary.lead || "单人"}`}
    >
      <i
        className="golf-score-dot"
        style={{ backgroundColor: ballColors[summaryActor] }}
        aria-hidden="true"
      />
      <span className="golf-mini-name">{summaryName}</span>
      <span className="golf-mini-strokes"><strong>{summary.strokes}</strong> 杆</span>
      {summary.lead && (
        <span className="golf-mini-lead" data-lead={summary.leadKind}>{summary.lead}</span>
      )}
    </div>
  ) : null;
  return (
    <section
      className={`party-game golf-table golf-3d-table${immersive ? " golf-immersive" : ""}`}
      aria-label="迷你高尔夫 3D"
      onPointerDownCapture={dismissDemo}
    >
      {immersive ? (
        <>
          <header className="party-game-head">
            <div className="golf-hud-title">
              <div className="golf-hud-meta">
                <small>第 {view.hole + 1} / {view.holes} 洞</small>
                <span className="golf-par-chip">标准杆 {course.par}</span>
                {statusTags}
              </div>
              <h2>{course.name}</h2>
            </div>
            <div className="golf-hud-actions">
              {miniScore}
              <Button
                type="button"
                className="golf-tool-toggle"
                aria-expanded={toolsOpen}
                aria-controls={toolsId}
                onClick={() => setToolsOpen((open) => !open)}
              >
                {toolsOpen ? "收起" : "镜头"}
              </Button>
            </div>
          </header>
          {toolsOpen && (
            <div
              id={toolsId}
              className="golf-tools-panel"
              role="group"
              aria-label="镜头与球位工具"
            >
              {!mobile && <span className="golf-camera-hint">WASD 移动镜头，QE 旋转</span>}
              {cameraTools}
            </div>
          )}
        </>
      ) : (
        <header className="party-game-head">
          <div>
            <small>第 {view.hole + 1} / {view.holes} 洞</small>
            <h2>{course.name}</h2>
          </div>
          <div className="party-game-tags">
            <span>标准杆 {course.par}</span>
            {statusTags}
            {!mobile && <span className="golf-camera-hint">WASD 移动镜头，QE 旋转</span>}
            {cameraTools}
          </div>
        </header>
      )}
      <div
        ref={host}
        className="golf-3d-host"
        data-ready={status.phase === "ready"}
        data-golf-gesture={gestureKind ?? undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerEnd}
        onLostPointerCapture={onPointerEnd}
      >
        {status.phase !== "ready" && (
          <div className="golf-3d-loading" role="status">
            {status.phase === "error" ? status.message : "正在加载 3D 球场"}
          </div>
        )}
        {showDemo && ballHud && (
          <div
            className="golf-drag-demo"
            style={{ left: ballHud.x, top: ballHud.y }}
            data-golf-demo="drag"
          >
            <div
              className="golf-drag-demo-track"
              style={{ transform: `rotate(${ballHud.angle}rad)` }}
              aria-hidden="true"
            >
              <i className="golf-drag-demo-dot" />
            </div>
            <span className="golf-drag-demo-label">拖球蓄力</span>
          </div>
        )}
      </div>
      {!immersive && (
        <ol className="party-game-scores" aria-label="杆数">
          {view.players.map((player, index) => (
            <li key={index} aria-current={actor === index}>
              <i className="golf-score-dot" style={{ backgroundColor: ballColors[index] }} aria-hidden="true" />
              <span>{snapshot.seats[index]?.name || `玩家 ${index + 1}`}</span>
              {view.phase === "finished" && totals[index] === best ? <small>获胜</small> : player.sunk && !moving[index] && <small>进洞</small>}
              <strong>{view.phase === "putting" ? player.strokes : totals[index]} 杆</strong>
            </li>
          ))}
        </ol>
      )}
      {view.phase === "putting" && seated && (
        <div className="party-game-controls golf-controls">
          {pullPhase && (
            <div
              className={`golf-pull-meter${pullPhase === "cancelled" ? " is-cancelled" : ""}`}
              role="status"
              data-golf-pull={pullPhase}
            >
              <strong>{pullLabel}</strong>
              {pullPhase === "charging" && <small>松手推杆</small>}
            </div>
          )}
          <label className="golf-control">
            <span className="golf-control-head">
              <span>方向</span>
              <b>{directionDeg}°</b>
            </span>
            <Slider aria-label="方向" valueText={`${directionDeg} 度`} origin={0} disabled={!canPutt} min={-180} max={180} step={1} value={directionDeg} onValueChange={(degrees) => setAim((degrees * Math.PI) / 180)} />
          </label>
          <label className="golf-control">
            <span className="golf-control-head">
              <span>力度</span>
              <b>{powerPercent}%</b>
            </span>
            <Slider aria-label="力度" valueText={`${powerPercent}%`} disabled={!canPutt} min={4} max={100} step={1} value={powerPercent} onValueChange={(value) => setPower(value / 100)} />
          </label>
          <Button variant="primary" disabled={!canPutt} onClick={() => shoot(aim, power)}>推杆</Button>
        </div>
      )}
      {view.phase === "scorecard" && seated ? (
        <div className="party-game-controls">
          <Button variant="primary" disabled={!interactive || Object.keys(moving).length > 0 || (nextIn ?? 0) > 0} onClick={() => act({ type: "golf-next", hole: view.hole })}>下一洞</Button>
        </div>
      ) : view.phase === "finished" ? <div className="party-game-controls"><small role="status">总杆数结算</small></div> : null}
    </section>
  );
}
