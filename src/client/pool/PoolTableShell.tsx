import { useMediaQuery, useMobile } from "../use-mobile";
import type { ReactNode } from "react";
import type { PoolView } from "../../domain/pool/types";
import { Button, Slider } from "../ui/Controls";
import { poolBallColors } from "./colors";
import { elevationDegrees } from "../../domain/pool/cue";

const spinOptions: [string, number, number][] = [
  ["高杆", 0, 0.8],
  ["低杆", 0, -0.8],
  ["左塞", -0.8, 0],
  ["右塞", 0.8, 0],
  ["中杆", 0, 0],
];

export function PoolTableShell({
  view,
  remaining,
  power,
  onPower,
  onShoot,
  shotReady = true,
  spin,
  onSpin,
  elevation,
  onElevation,
  requiredElevation = 0,
  predict,
  onPredict,
  renderer,
  onRendererToggle,
  onResetCamera,
  cameraMode,
  onCameraToggle,
  hint,
  disabled,
  replay,
  children,
}: {
  view: PoolView;
  remaining: number | null;
  power: number;
  onPower?: (value: number) => void;
  onShoot?: () => void;
  shotReady?: boolean;
  spin: { x: number; y: number };
  onSpin: (spin: { x: number; y: number }) => void;
  elevation: number;
  onElevation: (elevation: number) => void;
  requiredElevation?: number;
  predict: boolean;
  onPredict: () => void;
  renderer: "2d" | "3d";
  onRendererToggle?: () => void;
  onResetCamera?: () => void;
  cameraMode?: "aim" | "orbit";
  onCameraToggle?: () => void;
  hint: string;
  disabled: boolean;
  replay: boolean;
  children: ReactNode;
}) {
  const mobile = useMobile();
  const compact = useMediaQuery("(max-height: 560px)");
  const immersive = renderer === "3d" && !replay && (mobile || compact);
  const compactLabels = mobile || immersive;
  const percent = Math.round(power * 100);
  const hasPower = power > 0;
  const powerText = hasPower ? `力度 ${percent}%` : "拖动设置力度";
  const elevationDeg = elevationDegrees(
    Math.max(elevation, requiredElevation),
  );
  const touchShot = (mobile || immersive) && onPower && onShoot && (
    <div className="pool-touch-shot" data-power={percent}>
      <div
        className="pool-touch-power"
        data-guide-target={immersive ? "pool.power" : undefined}
      >
        <Slider
          aria-label="击球力度"
          min={0}
          max={1}
          step={0.01}
          value={power}
          valueText={`力度 ${percent}%`}
          onValueChange={onPower}
          disabled={disabled}
        />
        <span
          className="pool-touch-power-label"
          data-active={hasPower ? "true" : undefined}
          aria-live="polite"
        >
          {powerText}
        </span>
      </div>
      <Button
        variant="primary"
        disabled={disabled || !shotReady || power < 0.03}
        onClick={onShoot}
      >
        {shotReady ? "击球" : "先放置白球"}
      </Button>
    </div>
  );
  const predictButton = (
    <Button
      data-guide-target="pool.predict"
      variant={predict ? "primary" : "secondary"}
      onClick={onPredict}
      disabled={disabled}
    >
      预计轨迹
    </Button>
  );
  const cameraButton = onCameraToggle && (
    <Button
      data-guide-target="pool.camera"
      variant={cameraMode === "orbit" ? "primary" : "secondary"}
      onClick={onCameraToggle}
    >
      {compactLabels
        ? cameraMode === "orbit"
          ? "击球视角"
          : "转视角"
        : cameraMode === "orbit"
          ? "返回击球"
          : "转动视角"}
    </Button>
  );
  const resetButton = onResetCamera && (
    <Button onClick={onResetCamera}>{compactLabels ? "复位" : "视角复位"}</Button>
  );
  const rendererButton = onRendererToggle && (
    <Button
      data-guide-target="pool.render"
      onClick={onRendererToggle}
      aria-label={`切换到 ${renderer === "3d" ? "2D" : "3D"} 渲染`}
    >
      {renderer === "3d" ? "2D" : "3D"}
    </Button>
  );
  const advancedControls = (
    <>
      <div className="pool-elevation" data-guide-target="pool.elevation" role="group" aria-label="杆身角度">
        <Slider
          aria-label="杆身角度"
          min={0}
          max={1}
          step={0.02}
          value={Math.max(elevation, requiredElevation)}
          onValueChange={onElevation}
          disabled={disabled}
        />
        <span className="pool-elevation-label">
          <span>杆身 {elevationDeg}°</span>
          {requiredElevation > elevation + 0.005 && (
            <span className="pool-elevation-warn">已抬高避让</span>
          )}
        </span>
      </div>
      <div className="pool-spin" data-guide-target="pool.spin" role="group" aria-label="杆法">
        {spinOptions.map(([label, x, y]) => (
          <Button
            key={label}
            variant={spin.x === x && spin.y === y ? "primary" : "secondary"}
            onClick={() => onSpin({ x, y })}
            disabled={disabled}
          >
            {label}
          </Button>
        ))}
      </div>
    </>
  );
  const secondaryControls = (
    <>
      <div className="pool-secondary-actions">
        {predictButton}
        {cameraButton}
        {resetButton}
        {rendererButton}
      </div>
      {advancedControls}
    </>
  );
  return (
    <section
      className={`pool-table${immersive ? " pool-table-immersive" : ""}`}
      data-renderer={renderer}
    >
      <header
        className="pool-heading"
        data-guide-target="pool.status"
        data-audit-overlay={immersive ? "true" : undefined}
      >
        <div>
          <small>
            玩家 {view.turn + 1}，第 {view.shotNumber + 1} 杆
            {view.mode === "eight-ball" &&
              !view.openTable &&
              `，${view.groups[0] === 0 ? "玩家 1 全色" : "玩家 1 花色"} / ${view.groups[1] === 0 ? "玩家 2 全色" : "玩家 2 花色"}`}
          </small>
        </div>
        <span className="pool-message">
          {remaining !== null && (
            <time className="pool-clock">{remaining}s</time>
          )}
          {!/^(开球|玩家 \d+ (击球|继续击球))$/.test(view.message)
            ? view.message
            : ""}
        </span>
      </header>
      {view.mode === "party" && view.party && (
        <div
          className="pool-party-status"
          role="status"
          aria-label="派对台球进度"
          data-audit-overlay={immersive ? "true" : undefined}
        >
          {view.party.owners.map((ids, index) => {
            const left = ids.filter(
              (id) => !view.balls.find((ball) => ball.id === id)?.pocketed,
            ).length;
            return (
              <span
                key={index}
                data-player={index}
                data-turn={view.turn === index}
              >
                <b
                  className="pool-party-dot"
                  style={{
                    background: poolBallColors[ids[0]] ?? "transparent",
                  }}
                  aria-hidden="true"
                />
                玩家 {index + 1} 剩 {left}
              </span>
            );
          })}
          <span>⚡ 闪电球 · ★ 金球</span>
        </div>
      )}
      {children}
      {immersive ? (
        <div className="pool-hud pool-hud-compact" data-audit-overlay="true">
          {!replay && (
            <div className="pool-compact-bar">
              {touchShot}
              <details className="pool-advanced pool-secondary">
                <summary aria-label="更多击球设置">更多</summary>
                <div className="pool-advanced-panel">{secondaryControls}</div>
              </details>
            </div>
          )}
        </div>
      ) : (
        <div className="pool-hud">
          <div className="pool-pockets" data-guide-target="pool.pockets">
            {view.balls
              .filter((ball) => ball.pocketed && ball.id !== 0)
              .map((ball) => (
                <span key={ball.id} data-ball={ball.id}>
                  {ball.id}
                </span>
              ))}
          </div>
          {!replay && (
            <div className="pool-controls">
              <div className="pool-control-shot">
                <span
                  className="pool-power"
                  data-guide-target="pool.power"
                  data-power={percent}
                >
                  <span className="pool-power-track" aria-hidden="true">
                    <span style={{ width: `${percent}%` }} />
                  </span>
                  {!touchShot && (
                    <>
                      <span className="pool-power-value">力度 {percent}%</span>
                      {!hasPower && (
                        <span className="pool-power-prompt">拖动设置力度</span>
                      )}
                    </>
                  )}
                </span>
                {touchShot}
                <small className="pool-hint">
                  {mobile ? "点桌面瞄准，调节力度后击球" : hint}
                </small>
              </div>
              <div className="pool-control-view">
                {predictButton}
                {cameraButton}
                {resetButton}
                {rendererButton}
              </div>
              <div className="pool-control-cue">{advancedControls}</div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
