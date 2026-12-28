import { tileFace, type TileFaceShape } from "./tile-face";

function FaceShape({ shape }: { shape: TileFaceShape }) {
  switch (shape.kind) {
    case "rect":
      return (
        <rect
          x={shape.x}
          y={shape.y}
          width={shape.width}
          height={shape.height}
          rx={shape.rx}
          fill={shape.fill}
          stroke={shape.stroke}
          strokeWidth={shape.strokeWidth}
        />
      );
    case "circle":
      return (
        <circle
          cx={shape.cx}
          cy={shape.cy}
          r={shape.r}
          fill={shape.fill}
          stroke={shape.stroke}
          strokeWidth={shape.strokeWidth}
        />
      );
    case "text":
      return (
        <text x={shape.x} y={shape.y} textAnchor="middle" fontSize={shape.size} fill={shape.fill}>
          {shape.content}
        </text>
      );
    case "path":
      return (
        <path
          d={shape.d}
          fill={shape.fill}
          stroke={shape.stroke}
          strokeWidth={shape.strokeWidth}
        />
      );
  }
}

export function MahjongTile({
  tile,
  transparent = false,
}: {
  tile: number;
  transparent?: boolean;
}) {
  const face = tileFace(tile, transparent);
  return (
    <svg viewBox="0 0 52 74" aria-hidden="true">
      {face.shapes.map((shape, index) => (
        <FaceShape key={index} shape={shape} />
      ))}
      {face.title && <title>{face.title}</title>}
    </svg>
  );
}
