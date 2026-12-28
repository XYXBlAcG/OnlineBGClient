import type { MinerObject } from "../../domain/miner/types";
import { objectArt } from "./art";

const GOLD = "rgb(255 174 14)";
const GOLD_DARK = "rgb(183 88 14)";
const GOLD_BRIGHT = "rgb(255 231 105)";
const GOLD_GLINT = "rgb(255,249,204)";
const GOLD_EDGE = "rgb(124 62 14)";

function hashId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) % 997;
  return h;
}

function GoldOre({ seed, large }: { seed: number; large: boolean }) {
  const tilt = ((seed % 7) - 3) * 3;
  return (
    <g transform={`rotate(${tilt}) scale(${large ? 1 : 0.94})`}>
      <path
        d="M-0.84 0.12 L-0.6-0.56 L-0.04-0.84 L0.62-0.62 L0.88-0.06 L0.66 0.58 L0.08 0.84 L-0.56 0.66 Z"
        fill={GOLD}
        stroke={GOLD_EDGE}
        strokeWidth="0.065"
        strokeLinejoin="round"
      />
      <path
        d="M-0.6-0.56 L-0.04-0.84 L0.1-0.22 L-0.34 0.02 Z"
        fill={GOLD_BRIGHT}
      />
      <path
        d="M-0.84 0.12 L-0.6-0.56 L-0.34 0.02 L-0.5 0.5 Z"
        fill={GOLD_DARK}
      />
      <path d="M0.1-0.22 L0.62-0.62 L0.88-0.06 L0.4 0.2 Z" fill={GOLD_BRIGHT} />
      <path d="M0.4 0.2 L0.88-0.06 L0.66 0.58 L0.08 0.84 Z" fill={GOLD_DARK} />
      <path
        d="M-0.34 0.02 L0.1-0.22 L0.4 0.2 L0.08 0.84 L-0.56 0.66 L-0.5 0.5 Z"
        fill={GOLD}
      />
      <path d="M-0.34 0.02 L0.1-0.22 L0.16 0.08 Z" fill={GOLD_GLINT} />
      <path d="M0.4 0.2 L0.52 0.06 L0.46 0.34 Z" fill={GOLD_GLINT} />
      <path
        className="miner-glint"
        fill={GOLD_GLINT}
        d="M.28 -.44 .33 -.68 .57 -.74 .33 -.79 .28 -1.02 .22 -.79 -.02 -.74 .22 -.68Z"
      />
      {large && (
        <path
          d="M-0.7 0.62 L-0.46 0.28 L-0.22 0.7 Z"
          fill={GOLD_BRIGHT}
          opacity="0.75"
        />
      )}
    </g>
  );
}

function RockOre({ seed, penalty }: { seed: number; penalty: boolean }) {
  const tilt = ((seed % 5) - 2) * 5;
  return (
    <g transform={`rotate(${tilt})`}>
      <path
        d="M-0.8 0.26 L-0.5-0.54 L0.14-0.78 L0.74-0.38 L0.82 0.3 L0.34 0.76 L-0.4 0.7 Z"
        fill="rgb(104,112,122)"
        stroke="rgb(48,54,63)"
        strokeWidth="0.06"
        strokeLinejoin="round"
      />
      <path
        d="M-0.5-0.54 L0.14-0.78 L0.06-0.2 L-0.42-0.08 Z"
        fill="rgb(151,160,170)"
      />
      <path
        d="M-0.8 0.26 L-0.5-0.54 L-0.42-0.08 L-0.56 0.38 Z"
        fill="rgb(79,86,96)"
      />
      <path
        d="M0.74-0.38 L0.82 0.3 L0.34 0.76 L0.2 0.18 Z"
        fill="rgb(86,93,103)"
      />
      <path
        d="M0.06-0.2 L0.74-0.38 L0.2 0.18 L0.34 0.76 L-0.4 0.7 L-0.56 0.38 L-0.42-0.08 Z"
        fill="rgb(120,129,139)"
      />
      <path
        d="M0.06-0.2 L0.28-0.28 L0.2 0.18 Z"
        fill="rgb(176,183,190)"
        opacity="0.8"
      />
      {penalty && (
        <path
          d="M-0.3 0.06 L0.32 0.34 L0.24 0.48 L-0.36 0.2 Z"
          fill="rgb(124,98,78)"
        />
      )}
    </g>
  );
}

function DiamondOre({ seed }: { seed: number }) {
  const tilt = ((seed % 5) - 2) * 4;
  return (
    <g transform={`rotate(${tilt})`}>
      <path
        d="M-0.72-0.2 L-0.34-0.72 L0.34-0.72 L0.72-0.2 L0 0.82 Z"
        fill="rgb(72,126,196)"
        stroke="rgb(30,66,116)"
        strokeWidth="0.06"
        strokeLinejoin="round"
      />
      <path d="M-0.72-0.2 L-0.34-0.72 L0.02-0.2 Z" fill="rgb(170,220,255)" />
      <path d="M-0.34-0.72 L0.34-0.72 L0.02-0.2 Z" fill="rgb(120,186,240)" />
      <path d="M0.34-0.72 L0.72-0.2 L0.02-0.2 Z" fill="rgb(66,132,204)" />
      <path d="M-0.72-0.2 L0.02-0.2 L0 0.82 Z" fill="rgb(48,100,168)" />
      <path d="M0.02-0.2 L0.72-0.2 L0 0.82 Z" fill="rgb(92,156,222)" />
      <path d="M-0.2-0.5 L-0.06-0.62 L0-0.32 Z" fill="rgb(235,250,255)" />
      <path
        d="M0.02-0.2 L0.18 0.06 L0.04 0.12 Z"
        fill="rgb(220,244,255)"
        opacity="0.9"
      />
    </g>
  );
}

export function OreArt({
  object,
  radius,
}: {
  object: MinerObject;
  radius: number;
}) {
  const r = radius;
  const seed = hashId(object.id);
  const gold = object.kind.startsWith("gold");
  if (object.kind === "bag") {
    return (
      <g
        transform={`scale(${r}) rotate(${(seed % 17) - 8})`}
        stroke="rgb(73 29 32)"
        strokeWidth=".08"
        strokeLinejoin="round"
      >
        <path
          d="M-.29-.42-.53-.85-.1-.8.2-1 .48-.83.27-.4Z"
          fill="rgb(255 184 93)"
        />
        <path
          d="M-.32-.47Q-1 .03-.84.55C-.57 1.05 .58 1.04 .84.58Q1 .14.28-.47Z"
          fill="rgb(216 91 35)"
        />
        <path
          d="M-.32-.39Q-.97 .3-.49 .56C.28 .88 .67 .01 .23-.39Z"
          fill="rgb(255 171 64)"
          stroke="none"
        />
        <path
          d="M-.35-.32Q-.57-.61-.2-.58H.34Q.57-.54.35-.31Z"
          fill="rgb(255 231 109)"
        />
        <path
          d="M-.27 .09Q-.22-.18 .05-.12C.42-.05 .24 .19 .09 .2L.02 .34M0 .55v.02"
          fill="none"
          strokeWidth=".15"
          strokeLinecap="round"
        />
      </g>
    );
  }
  if (
    !gold &&
    !object.kind.startsWith("rock") &&
    object.kind !== "timeTrap" &&
    object.kind !== "diamond" &&
    object.kind !== "chargeCrystal"
  ) {
    return (
      <image
        href={objectArt[object.kind]}
        x={-r}
        y={-r}
        width={r * 2}
        height={r * 2}
        preserveAspectRatio="xMidYMid meet"
      />
    );
  }
  const ore = gold ? (
    <GoldOre seed={seed} large={object.kind === "goldLarge"} />
  ) : object.kind === "timeTrap" ? (
    <RockOre seed={seed} penalty />
  ) : object.kind.startsWith("rock") ? (
    <RockOre seed={seed} penalty={false} />
  ) : (
    <DiamondOre seed={seed} />
  );
  return <g transform={`scale(${r * 1.18})`}>{ore}</g>;
}
