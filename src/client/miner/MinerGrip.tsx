const TAU = Math.PI * 2;
const frac = (n: number) => n - Math.floor(n);
const DARK = "rgb(56 33 21)";
const COPPER = "rgb(255 173 66)";
const STEEL = "rgb(220 224 215)";

export function MinerGrip({
  radius,
  heavy,
}: {
  radius: number;
  heavy: boolean;
}) {
  const open = radius <= 0;
  const r = open ? 0 : Math.min(6.5, Math.max(3.5, radius));
  const half = open ? 1.9 : r * 0.96;
  const tip = open ? 2 : r * 1.06;
  const w = heavy ? 1.22 : 1;
  const jaw = (side: "left" | "right") => {
    const s = side === "left" ? -1 : 1;
    const path = open
      ? `M0 0 L${half * s} 1.65 L${1.18 * s} 3.1`
      : `M0 0 Q${half * s} 0 ${half * s} ${tip} L${half * 0.78 * s} ${tip + r * 0.33}`;
    return (
      <g
        key={side}
        className="miner-jaw"
        data-side={side}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        <path d={path} stroke={DARK} strokeWidth={w} />
        <path d={path} stroke={STEEL} strokeWidth={w * 0.52} />
        <circle
          cx={half * s}
          cy={open ? 1.65 : tip}
          r={w * 0.53}
          fill={COPPER}
          stroke={DARK}
          strokeWidth="0.24"
        />
      </g>
    );
  };
  return (
    <g className="miner-grip" aria-hidden="true">
      {jaw("left")}
      {jaw("right")}
      <circle
        cx="0"
        cy="0"
        r={heavy ? 1.05 : 0.8}
        fill="currentColor"
        stroke={DARK}
        strokeWidth="0.3"
      />
    </g>
  );
}

export function GripBurst({ rock }: { rock: boolean }) {
  const fill = rock ? "rgb(197 224 230)" : "rgb(255 201 47)";
  const shards = Array.from({ length: 11 }, (_, i) => {
    const seed = (k: number) => frac(Math.sin(i * k + 0.7) * 43758.5453);
    const a = (i / 11) * TAU + seed(12.9898) * 0.32;
    const len = 5.6 + seed(78.233) * 2.2;
    const w = 0.06 + seed(37.719) * 0.12;
    const r0 = 3.3 + seed(91.721) * 1.2;
    const x1 = Math.cos(a - w) * r0,
      y1 = Math.sin(a - w) * r0;
    const x2 = Math.cos(a + w) * (r0 + 0.8),
      y2 = Math.sin(a + w) * (r0 + 0.8);
    const tx = Math.cos(a + w * 0.4) * len,
      ty = Math.sin(a + w * 0.4) * len;
    return `M${x1} ${y1}L${x2} ${y2}L${tx} ${ty}Z`;
  });
  return (
    <g className="miner-burst">
      {shards.map((d, i) => (
        <path key={i} d={d} fill={i % 3 === 0 ? "rgb(255 249 205)" : fill} />
      ))}
    </g>
  );
}
