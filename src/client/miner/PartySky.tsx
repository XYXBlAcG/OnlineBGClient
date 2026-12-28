const flags = [
  "rgb(255 85 49)",
  "rgb(255 198 38)",
  "rgb(42 180 160)",
  "rgb(255 250 185)",
];

function FairTent({ x, size }: { x: number; size: number }) {
  return (
    <g transform={`translate(${x} 7.7) scale(${size})`}>
      <path d="M0-8V-12" stroke="rgb(145 68 42)" strokeWidth=".32" />
      <path d="M0-12Q1-13 3-11.6L0-10Z" fill="rgb(230 66 47)" />
      <path d="M-5 0V-4L0-9 5-4V0Z" fill="rgb(255 240 170)" />
      <path
        d="M-6-3Q-2-6 0-9L-3-3V0H-5V-3ZM6-3Q2-6 0-9L3-3V0H5V-3ZM0-9 -1.2-3H1.2Z"
        fill="rgb(231 80 47)"
      />
      <path d="M-1.6 0 0-3 1.7 0Z" fill="rgb(119 48 39)" />
      <path d="M0-9 6-3H5V0H0Z" fill="rgb(145 44 32)" opacity=".23" />
    </g>
  );
}

function Bunting({
  x,
  y,
  span,
  sag,
  count,
}: {
  x: number;
  y: number;
  span: number;
  sag: number;
  count: number;
}) {
  const step = span / count;
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d={`M0 0Q${span / 2} ${sag * 2} ${span} 0`}
        fill="none"
        stroke="rgb(123 66 41)"
        strokeWidth=".24"
      />
      {Array.from({ length: count }, (_, i) => {
        const t = (i + 0.5) / count;
        const height = 4 * sag * t * (1 - t);
        const slope = (4 * sag * (1 - 2 * t)) / span;
        return (
          <path
            key={i}
            transform={`translate(${span * t} ${height})`}
            d={`M${-step * 0.4} ${-step * 0.4 * slope}L${step * 0.4} ${step * 0.4 * slope} ${-step * 0.25 * slope} 2.45Z`}
            fill={flags[i % flags.length]}
            stroke="rgb(129 56 29 / 50%)"
            strokeWidth=".1"
          />
        );
      })}
    </g>
  );
}

export function PartySky({ id, seats }: { id: string; seats: number }) {
  // Keep the tower in the gap between two crews, slightly left of the
  // midpoint because the workers stand to the left of the crank.
  const tower = seats === 3 ? 65 : seats === 5 ? 57 : 48;
  return (
    <g>
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="rgb(36 176 213)" />
          <stop offset=".65" stopColor="rgb(154 225 215)" />
          <stop offset="1" stopColor="rgb(255 228 140)" />
        </linearGradient>
      </defs>
      <rect y="-14" width="100" height="22.5" fill={`url(#${id})`} />
      <g fill="rgb(255 253 212)">
        <path
          d="M-2 1V-5Q2-8 4-5Q7-6 9-3Q12-3 15 0ZM17 0Q20-4 23-3Q25-10 29-6Q31-8 33-4Q37-4 39-1ZM42-2Q45-7 48-4Q52-12 57-5Q61-6 64-2ZM70-1Q72-4 75-4Q78-10 82-5Q85-5 87-1ZM90 1Q92-4 95-3Q98-8 102-5V1Z"
          opacity=".88"
        />
        <path d="M14-6h6l-1-.6h-4ZM62-5h7l-2-.7h-4ZM84-7h7l-2-.5h-4Z" />
      </g>
      <path
        d="M0 5 7-2 12-2 13 1 20 4 24 1 26 1 27-1 33-1 34 3 42 0 45 1 50-3 53-3 54 0 60 3 67-1 74 2 80-2 84-2 85 1 91 3 96-1 100-2V8H0Z"
        fill="rgb(245 172 96)"
      />
      <path
        d="M0 3 11 5 18 1 20 2 25 5 33 3 36 4 46 2 50 6 58 3 65 5 73 1 82 5 93 1 100 5V9H0Z"
        fill="rgb(209 108 62)"
      />
      <path
        d="M0 4 9 6 20 5 24 7 40 5 58 6 65 4 80 7 93 5 100 6V8H0Z"
        fill="rgb(170 80 44)"
      />
      <g
        transform={`translate(${tower} 7.8)`}
        stroke="rgb(142 70 46)"
        strokeWidth=".55"
        fill="none"
      >
        <path d="M-3 0-2-9H2L3 0M-2-6 2.5 0M2-6-2.5 0M-3-6H3" />
        <path d="M-2.4-6V-11H2.4V-6Z" fill="rgb(204 112 48)" />
        <path d="M-2.4-7.5H2.4M-2.4-10H2.4" />
        <path d="M-3-11 0-13 3-11Z" fill="rgb(189 69 45)" />
      </g>
      <FairTent x={3.6} size={0.97} />
      {seats < 6 && <FairTent x={24} size={0.6} />}
      {seats < 6 && <FairTent x={75} size={0.57} />}
      <FairTent x={96.3} size={1} />
      <Bunting x={-2} y={-14} span={26} sag={4.7} count={10} />
      <Bunting x={24} y={-14} span={26} sag={3.3} count={10} />
      <Bunting x={50} y={-14} span={26} sag={3.3} count={10} />
      <Bunting x={76} y={-14} span={26} sag={4.7} count={10} />
      <path d="M0 7H100V11H0Z" fill="rgb(91 42 26)" />
      <path d="M0 7H100V8.4H0Z" fill="rgb(255 203 101)" />
      <path d="M0 8.5H100V10.2H0Z" fill="rgb(169 82 35)" />
      {Array.from({ length: 12 }, (_, i) => (
        <g key={i} transform={`translate(${i * 9} 7)`}>
          <path
            d="M0 0 -.3 1.4V3.4M1.7 2.2H5"
            stroke="rgb(91 42 26)"
            strokeWidth=".23"
            fill="none"
          />
          <path d="M.8 .4H6.2" stroke="rgb(255 244 168)" strokeWidth=".3" />
          <circle cx=".6" cy="2.4" r=".3" fill="rgb(87 46 33)" />
        </g>
      ))}
    </g>
  );
}
