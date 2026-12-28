const silhouettes = {
  ruins:
    "M3 62h94M9 58l19-27 9 11 17-38 26 44 6-9 11 19M30 54l24-50-4 28 8-6 14 28M7 52V19h12v16M5 15h16v4H5zM83 31V16h10v25",
  garden:
    "M4 60q40-10 90 0M40 54q18-10 10-27M65 54q-13-13-7-26M17 25Q44-22 92 23Q64 37 17 25ZM18 25q34-9 74-2M33 57q-11-4-8-17M4 40Q18 17 40 40Q22 46 4 40ZM75 55q8-9 9-18q-13 6-9 18",
  forge:
    "M8 57H95M14 51V16h9v23M75 39V6h9v45M31 55V38l-7-7 9-12 10 4 4-12h14l2 12 11 4-4 14 5 11M40 51a16 16 0 1 1 25 0M47 43a6 6 0 1 0 12 0a6 6 0 1 0-12 0",
  mirror:
    "M6 56H94M21 62H80M32 68h27M27 52L11 26l13-6 16 25M43 52L34 15 52 2l15 17-9 33M52 2l-6 19 5 31 8-29-7-21M64 50l13-25 13 4-13 23M34 15l12 6 13 2 8-4",
};
export function AtlasTerrain({ biome }: { biome: keyof typeof silhouettes }) {
  return (
    <g
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <defs>
        <pattern
          id="exp-terrain"
          width="588"
          height="346"
          patternUnits="userSpaceOnUse"
        >
          {[0, 8, 16, 24, 32].map((i) => (
            <path
              key={i}
              opacity=".065"
              transform={`translate(0 ${i})`}
              d="M0 155C115 156 91 47 233 64S388 282 488 198Q548 155 588 155"
            />
          ))}
          <g opacity=".31">
            <path d={silhouettes[biome]} transform="translate(145 8)" />
            <path
              d={silhouettes[biome]}
              transform="translate(452 252) scale(.76)"
            />
            <path d="M48 222q6-5 12 0t12 0t12 0m-30 10q6-5 12 0t12 0M342 100l8-18 8 18h-16l8-8m16 4 5-10 6 10M240 260l5-12 5 12h-10" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#exp-terrain)" stroke="none" />
    </g>
  );
}
