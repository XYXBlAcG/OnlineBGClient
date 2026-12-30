import { MinerRigMotion } from "./rig-motion";
import { RoguelikeHud } from "../ui/RoguelikeHud";
import {
  memo,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  MINE_DEPTH,
  PIVOT_Y,
  hookPoint,
  quickHook,
  isMinerShop,
  shopDrop,
} from "../../domain/miner/geometry";
import {
  minerCharacters,
  minerItems,
  minerMechanics,
  minerObjects,
} from "../../domain/miner/content";
import type {
  MinerCharacterId,
  MinerItemId,
  MinerMove,
  MinerObject,
  MinerView,
} from "../../domain/miner/types";
import { shopPrice } from "../../domain/miner/rules";
import { useGameBinding, useGameCommands } from "../use-game-commands";
import { Shortcut } from "../ui/Shortcut";
import type { ReactNode } from "react";
import { playerColor } from "./art";

import { GripBurst, MinerGrip } from "./MinerGrip";
import { useGrabFeedback } from "./use-grab-feedback";
import { PartyMiner, PartyPortrait } from "./PartyMiner";
import { PartyWinch, winchPainter } from "./PartyWinch";
import { PartyCave } from "./PartyCave";
import { PartySky } from "./PartySky";
import { OreArt } from "./MinerStageArt";

type Point = ReturnType<typeof hookPoint>;
const width = 100;
const floor = MINE_DEPTH * width;
const pivot = PIVOT_Y * width;
const pointAt = (angle: number, length: number, x: number): Point => {
  const point = hookPoint(angle, length, x);
  return { x: point.x * width, y: point.y * width };
};

// Correct the angle after projecting the field to a non-square screen.
// The hook pivot remains the exact endpoint of the projected line.
function clawTransform(end: Point, angle: number, aspect: number) {
  const radians = (angle * Math.PI) / 180;
  const degrees =
    (Math.atan2(Math.sin(radians) * aspect, Math.cos(radians)) * 180) / Math.PI;
  const scale = Math.sqrt(aspect);
  return `translate(${end.x} ${end.y}) scale(${1 / scale} ${scale}) rotate(${-degrees})`;
}

function Ore({ object, buried }: { object: MinerObject; buried?: boolean }) {
  const radius = object.radius * width;
  const definition = minerObjects[object.kind];
  const marker = definition.timeChangeMs
    ? "−3s"
    : definition.charge
      ? "⚡"
      : null;
  return (
    <g className="miner-ore" data-ore={object.kind}>
      {buried && (
        <g transform={`scale(${radius})`}>
          <path
            d="M-1 .22 Q-1 -.42 -.5 -.68 L.16 -.8 .82 -.32 1.05 .38 .52 .98 -.4 1.07 -.88 .69Z"
            fill="rgb(48 16 31 / 39%)"
          />
          <path
            d="M-.84 .77 -.29 1.08 .62 .98"
            fill="none"
            stroke="rgb(255 201 121 / 40%)"
            strokeWidth=".07"
          />
        </g>
      )}
      {marker && <title>{definition.name}</title>}
      {object.frozen && (
        <circle r={radius + 0.3} fill="#9ce4eb" opacity=".55" />
      )}
      <OreArt object={object} radius={radius} />
      {marker && (
        <text
          className="miner-ore-marker"
          data-penalty={!!definition.timeChangeMs}
          y={radius * 0.82}
          textAnchor="middle"
        >
          {marker}
        </text>
      )}
    </g>
  );
}

// These layers do not depend on the room clock. Leave the animated spool
// in place across snapshots and keep the backdrop out of the tick render.
const MineScene = memo(function MineScene({
  id,
  seats,
}: {
  id: string;
  seats: number;
}) {
  return (
    <g aria-hidden="true" className="party-scene">
      <PartyCave id={`canyon${id}`} />
      <PartySky id={`sky${id}`} seats={seats} />
    </g>
  );
});

const Winch = memo(function Winch({
  character,
  own,
  paid,
}: {
  character: MinerCharacterId;
  own: boolean;
  paid: boolean;
}) {
  return (
    <g className="miner-winch" data-character={character}>
      <ellipse cx="-2.2" cy="0" rx="6" ry=".72" fill="rgb(60 25 27 / 44%)" />
      <g className="miner-worker">
        <g className="party-pose">
          <PartyMiner character={character} happy={paid} />
        </g>
      </g>
      <PartyWinch />
      {own && (
        <path
          className="party-pointer"
          d="M-.9 -9.9H3.5L1.3 -7.5Z"
          stroke="rgb(74 33 19)"
          strokeWidth=".4"
          strokeLinejoin="round"
          fill="rgb(255 229 66)"
        />
      )}
    </g>
  );
});

const pennants = [
  "rgb(255 104 85)",
  "rgb(95 237 222)",
  "rgb(255 226 68)",
  "rgb(255 248 203)",
];

function Celebration() {
  return (
    <g className="party-confetti" aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 14 - 63})`}>
          <path
            d={
              i % 3
                ? "M-.28 -.8H.28V.5H-.28Z"
                : "M0 -1 .28 -.25 1 0 .28 .25 0 1 -.28 .25 -1 0 -.28 -.25Z"
            }
            fill={pennants[i % pennants.length]}
            style={
              {
                "--height": -9 - ((i * 3) % 5) + "px",
                "--delay": (i % 4) * 28 + "ms",
              } as CSSProperties
            }
          />
        </g>
      ))}
    </g>
  );
}

export function MinerLive({
  view,
  actor,
  names,
  send,
  pending,
  frozen,
  pauseControl,
  extraControls,
  version,
}: {
  version?: number;
  view: MinerView;
  actor: number;
  names: string[];
  send: (move: MinerMove) => void;
  pending: boolean;
  frozen: boolean;
  pauseControl?: ReactNode;
  extraControls?: ReactNode;
}) {
  const node = view.node!;
  const shop = isMinerShop(view.phase);
  const player = view.players[actor];
  const hook = player?.hook;
  const character = player && minerCharacters[player.character];
  const target = node.objects.find(
    (object) => !object.removed && object.id === hook?.targetId,
  );
  const charge =
    character &&
    Math.max(
      1,
      character.charge -
        view.perks.filter((perk) => perk === "specialist").length,
    );
  const haul = !shop && hook?.phase === "reel" && (target?.weight ?? 0) >= 4;
  const action = view.lastAction;
  const flashes = useGrabFeedback(view, frozen || shop, version);
  const ownBank = flashes.find((f) => f.seat === actor && f.kind === "bank");
  const pull = flashes.find(
    (f) => f.seat === actor && (f.kind === "haul" || f.kind === "miss"),
  );
  const beat = haul ? hook!.nextBeatTick - view.tick : 0;
  const ready = haul && Math.abs(beat) <= 1;
  const beatFill = ready ? 6 : Math.max(0, Math.min(6, 6 - beat));
  const low = !view.untimed && node.timeLeftMs <= 10_000;
  const artId = useId();
  const [aspect, setAspect] = useState(1);
  const scene = useRef<SVGSVGElement>(null);
  const latest = useRef(view);
  latest.current = view;
  const samples = useRef(new Map<number, MinerRigMotion>());
  const cast = useRef<{ angle: number; at: number; tick: number } | null>(null);
  const localAngle = samples.current.get(actor)?.angle ?? hook?.angle ?? 0;
  const localPoint = pointAt(
    localAngle,
    hook?.length ?? 0,
    hook?.pivotX ?? 0.5,
  );

  const canCast =
    !pending &&
    !frozen &&
    !!player &&
    !view.ready.includes(actor) &&
    (haul ||
      (hook?.phase === "swing" && (!shop || view.shopOffers.length > 0)));
  const castBinding = useGameBinding("miner.drop", " ");
  const startCast = () => {
    if (!canCast) return;
    if (haul) return send({ type: "haul" });
    if (!hook || cast.current) return;
    const angle = samples.current.get(actor)?.angle ?? hook.angle;
    cast.current = { angle, at: performance.now(), tick: view.tick };
    send(shop ? shopDrop(view, actor, angle) : { type: "drop", angle });
  };
  useGameCommands([
    {
      id: "miner.drop",
      title: "下钩 / 节拍拉钩",
      scope: "miner",
      binding: " ",
      enabled: () => canCast,
      run: startCast,
    },
  ]);

  // Project the whole playing field into the available space. Counter-scale
  // the art at its centre, never the server coordinates of a rope or target.
  useEffect(() => {
    const svg = scene.current;
    if (!svg || shop) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (!width || !height) return;
      const ratio = width / height;
      setAspect(ratio);
      const factor = Math.sqrt(ratio);
      svg.style.setProperty("--ore-x", String(1 / factor));
      svg.style.setProperty("--ore-y", String(factor));
      // Reserve the name strip above the hats and fit adjacent seats.
      const spacing = 72 / Math.max(1, view.players.length - 1);
      const scale = Math.min(
        1.75,
        spacing / 13.2,
        Math.max(0.94, 1.94 - (height < 340 ? 185 : 310) / height) / ratio,
      );
      svg.style.setProperty("--rig-x", String(scale));
      svg.style.setProperty("--rig-y", String(scale * ratio));
    });
    observer.observe(svg);
    return () => observer.disconnect();
  }, [shop, view.players.length]);

  useEffect(() => {
    if (frozen) {
      samples.current.clear();
      cast.current = null;
      return;
    }
    const rigs = Array.from(
      scene.current?.querySelectorAll<SVGGElement>("[data-rig]") ?? [],
    );
    const winches = rigs.map(winchPainter);
    let frame: number;
    const paint = (time: number) => {
      const current = latest.current;
      for (const rig of rigs) {
        const seat = Number(rig.dataset.rig);
        const player = current.players[seat];
        const state = player.hook;
        const motion = samples.current.get(seat) ?? new MinerRigMotion();
        samples.current.set(seat, motion);
        const localCast = seat === actor ? cast.current : null;
        if (localCast && (state.phase !== "swing" || time - localCast.at > 450))
          cast.current = null;
        const preview = localCast && cast.current && state.phase === "swing";
        // Preview and confirmation share the same sample, so a zero-length
        // acknowledgement cannot snap the claw back to the winch.
        const sample = motion.sample(
          preview && !shop
            ? { ...state, phase: "shoot", length: 0, angle: localCast.angle }
            : state,
          preview && !shop ? localCast.tick : current.tick,
          time,
          quickHook(current, player),
          current.node ?? undefined,
        );
        const angle = preview ? localCast.angle : sample.angle;
        const length =
          preview && shop
            ? 0.035 + Math.min(0.17, (time - localCast.at) * 0.0014)
            : state.phase === "swing" && !preview
              ? 0.035
              : sample.length;
        const end = pointAt(angle, length, state.pivotX);
        winches[seat]?.(length, state.phase === "reel" && !!state.targetId);
        const rope = rig.firstElementChild!;
        rope.setAttribute("x2", String(end.x));
        rope.setAttribute("y2", String(end.y));
        rope.nextElementSibling!.setAttribute(
          "transform",
          clawTransform(end, angle, shop ? 1 : aspect),
        );
      }
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [actor, frozen, node.id, view.players.length, shop, aspect]);

  return (
    <section
      className="miner-live"
      data-frozen={frozen}
      data-shop={shop}
      data-controls={!!player}
    >
      <header className="miner-live-status">
        <div>
          <strong>{node.name}</strong>
          <small>第 {view.levelsPlayed + 1} 关</small>
        </div>
        {shop ? (
          <strong className="miner-stock-count">
            {view.shopOffers.length
              ? `剩余 ${view.shopOffers.length} 件`
              : "已售罄"}
          </strong>
        ) : view.untimed ? null : (
          <time data-low={low}>
            {Math.ceil(node.timeLeftMs / 1000)}
            <small>秒</small>
          </time>
        )}
        <div className="miner-live-goal">
          {pauseControl}
          {!shop &&
            (view.mode === "endless" ? (
              <RoguelikeHud
                metrics={[
                  {
                    name: "本关采集",
                    value: view.teamScore - view.levelScore,
                    limit: view.levelTarget,
                    tone: "gold",
                  },
                  { name: "团队生命", value: view.lives, tone: "health" },
                ]}
              />
            ) : view.teams.some((team) => team !== view.teams[0]) ? (
              <>
                <small>队伍得分</small>
                <strong>{view.teamScores.join(" : ")}</strong>
              </>
            ) : (
              <>
                <small>团队目标</small>
                <strong>
                  {view.teamScore} / {view.teamQuota}
                </strong>
              </>
            ))}
        </div>
      </header>
      {shop && (
        <div className="miner-shift-roster" aria-label="矿工">
          {view.players.map((other) => (
            <div
              key={other.seat}
              data-own={other.seat === actor}
              style={
                { "--rig": playerColor[other.seat] } as React.CSSProperties
              }
            >
              <PartyPortrait character={other.character} />
              <span title={names[other.seat]}>{names[other.seat]}</span>
              <strong>{other.score}</strong>
              {action?.actor === other.seat && !!action.value && (
                <b key={action.id} className="miner-payout">
                  {action.bonus ? "接力 " : ""}+{action.value}
                </b>
              )}
            </div>
          ))}
        </div>
      )}
      <div
        className="miner-cave"
        data-cave={node.sourceKind}
        style={{ "--mine-aspect": 1 / MINE_DEPTH } as CSSProperties}
      >
        <svg
          ref={scene}
          className="miner-cave-field"
          viewBox={
            shop ? `0 0 ${width} ${floor}` : `0 -14 ${width} ${floor + 14}`
          }
          preserveAspectRatio={shop ? "xMidYMid meet" : "none"}
          role="img"
          aria-label={shop ? "补给坑道与实时矿钩" : "矿洞与实时矿钩"}
        >
          {!shop ? (
            <MineScene id={artId} seats={view.players.length} />
          ) : (
            <>
              <defs>
                <linearGradient id={`cave${artId}`} x2=".26" y2="1">
                  <stop stopColor="var(--mine-stone-top)" />
                  <stop offset=".5" stopColor="var(--mine-stone-mid)" />
                  <stop offset="1" stopColor="var(--mine-stone-deep)" />
                </linearGradient>
                <pattern
                  id={`ore${artId}`}
                  width="14"
                  height="12"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M1 4l2-1 2 1-1 2H2ZM10 9l2 .6-1 1.3z"
                    fill="var(--mine-shadow)"
                    opacity=".22"
                  />
                  <path
                    d="m7 1 2 1m-6 7 2 1"
                    stroke="var(--mine-ledge)"
                    strokeWidth=".32"
                    opacity=".23"
                  />
                </pattern>
                <radialGradient id={`lamp${artId}`}>
                  <stop stopColor="#ffd38d" stopOpacity=".52" />
                  <stop offset="1" stopColor="#ffd38d" stopOpacity="0" />
                </radialGradient>
              </defs>
              <rect width={width} height={floor} fill={`url(#cave${artId})`} />
              <path
                d="M0 21 17 13 34 20 57 15 72 23 100 12V0H0Z"
                fill="var(--mine-stratum)"
              />
              <path
                d="M0 58 14 54 36 62 53 53 71 58 83 48 100 53V72H0Z"
                fill="var(--mine-shadow)"
                opacity=".52"
              />
              <rect width={width} height={floor} fill={`url(#ore${artId})`} />
              <path
                d="M0 10 8 8 21 10 40 6 53 8 67 6 85 9 100 7V0H0Z"
                fill="var(--mine-ledge)"
              />
              {[6, 94].map((x) => (
                <g key={x} transform={`translate(${x} 0)`}>
                  <circle cy="13" r="12" fill={`url(#lamp${artId})`} />
                  <path d="M0 0v9" stroke="#bd9062" strokeWidth=".3" />
                  <path
                    d="m-1.1 9-.65 3.1.75.7h2l.75-.7L1.1 9Z"
                    fill="#ffe09f"
                    stroke="#9c6647"
                    strokeWidth=".34"
                  />
                </g>
              ))}
            </>
          )}
          {node.waterLevel > 0 && (
            <g className="miner-water">
              <rect
                y={node.waterLevel * floor}
                width={width}
                height={(1 - node.waterLevel) * floor}
              />
              <path d={`M0 ${node.waterLevel * floor}H${width}`} />
            </g>
          )}
          {node.mechanics.includes("centerWall") && (
            <path
              d="M48.5 11 51 14 51.5 66 49 70Z"
              fill="#91a497"
              opacity=".35"
            />
          )}
          {shop && (
            <path
              className="miner-shop-shelf"
              d="M6 48H94v1.5H6Z M11 49.5h1.5V64H11Z M87.5 49.5H89V64h-1.5Z"
            />
          )}
          {node.objects
            .filter((object) => !object.removed && object.hookedBy === null)
            .map((object) => {
              const dim =
                node.mechanics.some((id) =>
                  [
                    "blackout",
                    "fog",
                    "sonar",
                    "fogRollsIn",
                    "risingFog",
                  ].includes(id),
                ) &&
                Math.hypot(
                  object.x * width - localPoint.x,
                  object.y * floor - localPoint.y,
                ) > 26;
              return (
                <g
                  key={object.id}
                  transform={`translate(${object.x * width} ${object.y * floor})`}
                  opacity={dim ? 0.48 : object.phantom ? 0.5 : 1}
                >
                  {object.offerItem ? (
                    (() => {
                      const offer = view.shopOffers.find(
                        ({ id }) => id === object.id,
                      );
                      if (!offer) return null;
                      const item = minerItems[offer.itemId];
                      const price = shopPrice(view, offer.price);
                      return (
                        <g
                          className="miner-crate"
                          data-affordable={!!player && player.coins >= price}
                          data-offer={offer.id}
                        >
                          <title>{`${item.name} · ${price} 金币 · ${item.description}`}</title>
                          <rect
                            x="-5.7"
                            y="-4.8"
                            width="11.4"
                            height="9.6"
                            rx="1.2"
                          />
                          <text y="2.3" fontSize="6.2" textAnchor="middle">
                            {item.emoji}
                          </text>
                          <text
                            y="9"
                            className="miner-crate-name"
                            textAnchor="middle"
                          >
                            {item.name}
                          </text>
                          <text
                            y="13"
                            className="miner-crate-price"
                            textAnchor="middle"
                          >
                            {price}
                          </text>
                        </g>
                      );
                    })()
                  ) : (
                    <Ore object={object} buried />
                  )}
                </g>
              );
            })}
          {action?.point && action.kind !== "tnt" && (
            <circle
              key={action.id}
              className="miner-vein-flash"
              cx={action.point.x * width}
              cy={action.point.y * floor}
              r="5"
              fill="none"
              stroke="var(--mine-lamp)"
              strokeWidth="1"
            />
          )}
          {action?.kind === "tnt" && action.point && (
            <circle
              key={action.id}
              className="miner-blast"
              cx={action.point.x * width}
              cy={action.point.y * floor}
              r="11"
              fill="none"
              stroke="#ffda96"
              strokeWidth="2"
            />
          )}
          {flashes.map(({ kind, id, ore }) => {
            if (!ore || (kind !== "grip" && kind !== "thaw")) return null;
            return (
              <g
                key={id}
                className="miner-contact"
                data-grab={kind}
                transform={`translate(${ore.x * width} ${ore.y * floor}) scale(${(ore.radius * width) / 4 / Math.sqrt(aspect)} ${((ore.radius * width) / 4) * Math.sqrt(aspect)})`}
              >
                <circle r="4.5" className="miner-dent" />
                <GripBurst
                  rock={kind === "thaw" || ore.kind.startsWith("rock")}
                />
              </g>
            );
          })}
          {view.players.map((other) => {
            const { hook: rig, seat } = other;
            const bank = flashes.find(
              (f) => f.seat === seat && f.kind === "bank",
            );
            const grip = flashes.find(
              (f) =>
                f.seat === seat &&
                f.kind === "grip" &&
                f.ore?.id === rig.targetId,
            );
            const tug = flashes.find(
              (f) => f.seat === seat && f.kind === "haul",
            );
            const current = samples.current.get(seat);
            const angle =
              !frozen && current && rig.phase === "swing"
                ? current.angle
                : rig.angle;
            const length = !frozen && current ? current.length : rig.length;
            const end = pointAt(
              angle,
              rig.phase === "swing" ? 0.035 : length,
              rig.pivotX,
            );
            const loaded = node.objects.find(
              (object) => object.id === rig.targetId && !object.removed,
            );
            return (
              <g
                key={seat}
                data-rig={seat}
                data-phase={rig.phase}
                data-own={seat === actor}
                data-loaded={!!loaded}
                data-gripping={grip ? true : undefined}
                data-celebrate={bank ? true : undefined}
                data-hauling={tug && loaded ? true : undefined}
                data-heavy={(loaded?.weight ?? 0) >= 4}
                color={
                  !shop && seat === actor
                    ? "rgb(255 224 80)"
                    : playerColor[seat]
                }
              >
                <line
                  x1={rig.pivotX * width}
                  y1={pivot}
                  x2={end.x}
                  y2={end.y}
                  stroke="currentColor"
                  strokeWidth={seat === actor ? ".46" : ".28"}
                  strokeLinecap="round"
                />
                <g transform={clawTransform(end, angle, shop ? 1 : aspect)}>
                  <g className="miner-cargo">
                    {loaded && (
                      <g transform={`translate(0 ${loaded.radius * width})`}>
                        {loaded.offerItem ? (
                          <g className="miner-crate">
                            <rect
                              x="-4.8"
                              y="-4.2"
                              width="9.6"
                              height="8.4"
                              rx="1"
                            />
                            <text y="2.5" fontSize="6.3" textAnchor="middle">
                              {minerItems[loaded.offerItem].emoji}
                            </text>
                          </g>
                        ) : (
                          <Ore object={loaded} />
                        )}
                      </g>
                    )}
                    {loaded &&
                      rig.nextBeatTick > 0 &&
                      !shop &&
                      seat === actor && (
                        <g
                          className="miner-beat"
                          data-ready={ready}
                          transform={`translate(0 ${loaded.radius * width})`}
                        >
                          <circle r={loaded.radius * width + 1.15} />
                          <circle
                            r={loaded.radius * width + 1.15}
                            pathLength="6"
                            strokeDasharray={`${beatFill} 6`}
                            transform="rotate(-90)"
                          />
                        </g>
                      )}
                    {!shop ? (
                      <MinerGrip
                        radius={(loaded?.radius ?? 0) * width}
                        heavy={(loaded?.weight ?? 0) >= 4}
                      />
                    ) : (
                      <g
                        className="miner-claw"
                        stroke="rgb(54 33 25)"
                        strokeWidth=".27"
                        strokeLinejoin="round"
                      >
                        <path
                          d="M-.4 -.3 -2 1.55 -1 3.1 -.82 1.65 0 .65 .82 1.65 1 3.1 2 1.55 .4 -.3Z"
                          fill="rgb(216 220 207)"
                        />
                        <circle r=".75" fill="currentColor" />
                      </g>
                    )}
                  </g>
                </g>
                {shop ? (
                  <>
                    {" "}
                    <rect
                      x={rig.pivotX * width - 1.9}
                      y={pivot - 1.55}
                      rx=".65"
                      width="3.8"
                      height="2.15"
                      fill="#304044"
                      stroke="currentColor"
                      strokeWidth=".24"
                    />
                    <circle
                      cx={rig.pivotX * width}
                      cy={pivot - 0.48}
                      r=".57"
                      fill="currentColor"
                    />
                  </>
                ) : (
                  <g transform={`translate(${rig.pivotX * width} ${pivot})`}>
                    {bank && (
                      <g
                        key={bank.id}
                        className="miner-delivery"
                        data-grab="bank"
                      >
                        {bank.ore && (
                          <g className="miner-lift">
                            <OreArt
                              object={bank.ore}
                              radius={bank.ore.radius * width}
                            />
                          </g>
                        )}
                        <g className="miner-coins">
                          {[-2, -1, 0, 1, 2].map((i) => (
                            <g
                              key={i}
                              className="miner-coin"
                              style={
                                {
                                  "--fan":
                                    i * (view.players.length >= 5 ? 1.6 : 2.5) +
                                    "px",
                                  "--delay": Math.abs(i) * 27 + "ms",
                                } as CSSProperties
                              }
                            >
                              <circle
                                r="1.25"
                                fill="rgb(255 188 29)"
                                stroke="rgb(127 58 11)"
                                strokeWidth=".23"
                              />
                              <circle
                                r=".93"
                                fill="none"
                                stroke="rgb(255 243 142)"
                                strokeWidth=".27"
                              />
                              <path
                                d="M0 -.56V.56"
                                stroke="rgb(170 81 17)"
                                strokeWidth=".33"
                              />
                            </g>
                          ))}
                        </g>
                      </g>
                    )}
                    <Winch
                      character={other.character}
                      own={seat === actor}
                      paid={!!bank}
                    />
                    {bank && (bank.amount ?? 0) >= 300 && (
                      <g key={`prize-${bank.id}`} className="party-prize">
                        <Celebration />
                      </g>
                    )}
                  </g>
                )}
              </g>
            );
          })}
        </svg>
        {!shop && (
          <div
            className="miner-badges"
            data-crowded={view.players.length >= 5}
            aria-label="矿工"
          >
            {view.players.map(({ seat, score, hook }) => {
              const bank = flashes.find(
                (f) => f.seat === seat && f.kind === "bank",
              );
              return (
                <div
                  key={seat}
                  data-own={seat === actor}
                  title={names[seat]}
                  aria-label={`${names[seat]}，得分 ${score}`}
                  style={
                    {
                      left: hook.pivotX * 100 + "%",
                      "--rig": playerColor[seat],
                      maxWidth:
                        72 / Math.max(3, view.players.length - 1) - 0.8 + "%",
                    } as CSSProperties
                  }
                >
                  <span>{seat === actor ? "我" : names[seat]}</span>
                  <strong key={score} data-paid={!!bank}>
                    {score}
                  </strong>
                  {bank && (
                    <b key={bank.id} className="miner-rig-payout" role="status">
                      {bank.bonus ? <small>接力 </small> : null}+{bank.amount}
                    </b>
                  )}
                </div>
              );
            })}
          </div>
        )}
        {node.waterLevel > 0 && (
          <p className="miner-water-hint">水下照常下钩，收放速度减慢</p>
        )}
        {!!node.mechanics.length && (
          <div className="miner-hazards">
            {node.mechanics.map((id) => (
              <span key={id} title={minerMechanics[id].description}>
                {id === "blackout" ? "矿灯熄灭 · 钩头照明" : minerMechanics[id].name}
              </span>
            ))}
          </div>
        )}
      </div>
      {player && (
        <footer className="miner-controls">
          <div className="miner-wallet">
            <span>金币</span>
            <strong key={player.coins} data-paid={!!ownBank}>
              {player.coins}
            </strong>
          </div>
          {shop &&
            action?.actor === actor &&
            (action.kind === "shop-miss" || action.kind === "buy") && (
              <span className="miner-shop-feedback" role="status">
                {action.text}
              </span>
            )}
          {!shop &&
            action?.actor === actor &&
            action.kind === "catch" &&
            action.value === undefined && (
              <span className="miner-shop-feedback" role="status">
                {action.text}
              </span>
            )}
          <div className="miner-control-buttons">
            <button
              type="button"
              className="miner-drop"
              data-ready={ready}
              data-haul={haul}
              data-pull={pull?.kind}
              disabled={!canCast}
              onClick={startCast}
            >
              {pull && (
                <span key={pull.id} role="status" className="miner-pull-result">
                  {pull.kind === "haul" ? "加速！" : "没踩准"}
                </span>
              )}
              {haul && (
                <span aria-hidden="true" className="miner-beat-track">
                  <i style={{ width: (beatFill * 100) / 6 + "%" }} />
                </span>
              )}
              {haul
                ? ready
                  ? "现在拉！"
                  : "节拍拉钩"
                : hook?.phase === "shoot"
                  ? "出钩中"
                  : hook?.phase === "reel"
                    ? "收钩中"
                    : "下钩"}{" "}
              <Shortcut binding={castBinding} />
            </button>
            {!shop && character && charge && (
              <button
                type="button"
                className="miner-skill"
                disabled={
                  pending ||
                  frozen ||
                  player.specialCharge < charge ||
                  (player.character === "merchant" && !target)
                }
                onClick={() => send({ type: "special" })}
              >
                {character.special}{" "}
                <span
                  className="miner-energy"
                  aria-label={`充能 ${Math.min(charge, player.specialCharge)}/${charge}`}
                >
                  {Array.from({ length: charge }, (_, i) => (
                    <i key={i} data-filled={i < player.specialCharge} />
                  ))}
                </span>
              </button>
            )}
          </div>
          <div className="miner-inventory">
            {!shop &&
              Object.entries(player.items)
                .filter(([, count]) => count > 0)
                .map(([id, count]) => {
                  const itemId = id as MinerItemId;
                  const item = minerItems[itemId];
                  return (
                    <button
                      type="button"
                      key={id}
                      aria-label={`${item.name} ×${count}`}
                      title={item.name}
                      disabled={
                        frozen || pending || (id === "dynamite" && !target)
                      }
                      onClick={() => send({ type: "use-item", itemId })}
                    >
                      {item.emoji}
                      <small>{count}</small>
                    </button>
                  );
                })}
          </div>
          {extraControls}
        </footer>
      )}
    </section>
  );
}
