import { tileName, tileSuit, tileType } from "../../domain/mahjong/types";

export const tileFaceColors = {
  body: "#347b65",
  backBody: "#286451",
  backInner: "#388579",
  backInnerStroke: "#abd3b6",
  backFrame: "#a3cbbd",
  face: "#fffdf6",
  faceStroke: "#d5d6cf",
  transparentFace: "#e8f6ff",
  transparentStroke: "#478db1",
  honor: "#243b4a",
  suits: ["#ab323b", "#215e9c", "#237957"],
} as const;

export const tileFontFamily = "system-ui, sans-serif";

export type TileFaceShape =
  | {
      kind: "rect";
      x: number;
      y: number;
      width: number;
      height: number;
      rx?: number;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
    }
  | {
      kind: "circle";
      cx: number;
      cy: number;
      r: number;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
    }
  | {
      kind: "text";
      x: number;
      y: number;
      size: number;
      fill: string;
      content: string;
    }
  | {
      kind: "path";
      d: string;
      fill?: string;
      stroke: string;
      strokeWidth?: number;
    };

export interface TileFace {
  title?: string;
  shapes: TileFaceShape[];
}

const ranks = ["一", "二", "三", "四", "五", "六", "七", "八", "九"];

export function tileFace(tile: number, transparent = false): TileFace {
  const colors = tileFaceColors;
  if (tile < 0)
    return {
      shapes: [
        {
          kind: "rect",
          x: 1,
          y: 2,
          width: 50,
          height: 71,
          rx: 6,
          fill: colors.backBody,
        },
        {
          kind: "rect",
          x: 3,
          y: 2,
          width: 46,
          height: 65,
          rx: 5,
          fill: colors.backInner,
          stroke: colors.backInnerStroke,
          strokeWidth: 2,
        },
        {
          kind: "rect",
          x: 8,
          y: 7,
          width: 36,
          height: 55,
          rx: 4,
          fill: "none",
          stroke: colors.backInnerStroke,
          strokeWidth: 1.4,
        },
        {
          kind: "rect",
          x: 6,
          y: 3,
          width: 40,
          height: 2,
          rx: 1,
          fill: colors.face,
        },
      ],
    };
  const rank = (tileType(tile) % 9) + 1;
  const suit = tileSuit(tile);
  const color = suit < 3 ? colors.suits[suit] : colors.honor;
  const shapes: TileFaceShape[] = [
    {
      kind: "rect",
      x: 1,
      y: 4,
      width: 50,
      height: 69,
      rx: 6,
      fill: colors.body,
    },
    {
      kind: "rect",
      x: 1,
      y: 1,
      width: 50,
      height: 67,
      rx: 6,
      fill: transparent ? colors.transparentFace : colors.face,
      stroke: transparent ? colors.transparentStroke : colors.faceStroke,
    },
  ];
  if (transparent)
    shapes.push({
      kind: "path",
      d: "M5 13V6H12M40 62H47V55",
      fill: "none",
      stroke: colors.transparentStroke,
      strokeWidth: 2,
    });
  if (suit === 3) {
    shapes.push({
      kind: "text",
      x: 26,
      y: 44,
      size: 30,
      fill: colors.honor,
      content: tileName(tile),
    });
  } else if (suit === 0) {
    shapes.push(
      {
        kind: "text",
        x: 26,
        y: 28,
        size: 26,
        fill: color,
        content: ranks[rank - 1],
      },
      { kind: "text", x: 26, y: 56, size: 27, fill: color, content: "萬" },
    );
  } else {
    // Use the whole tile for low ranks, with diagonal and mirrored groups.
    const layouts = [
      "",
      "4",
      "08",
      "048",
      "0268",
      "02468",
      "023568",
      "0123568",
      "01235678",
      "012345678",
    ];
    for (const cell of layouts[rank]) {
      const k = Number(cell),
        x = 26 + ((k % 3) - 1) * 13,
        y = 26 + (Math.floor(k / 3) - 1) * 14;
      if (suit === 1) {
        shapes.push({
          kind: "circle",
          cx: x,
          cy: y,
          r: rank === 1 ? 13 : rank < 6 ? 5.4 : 4.6,
          fill: colors.face,
          stroke: color,
          strokeWidth: rank === 1 ? 3 : 2,
        });
        const r = rank === 1 ? 7 : 1.9;
        const inset = k === 4 ? colors.suits[0] : color;
        shapes.push({
          kind: "path",
          d: `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`,
          fill: inset,
          stroke: inset,
          strokeWidth: 0.4,
        });
      } else {
        const h = rank === 1 ? 34 : rank < 6 ? 15 : 12;
        // A pale centre cut leaves a visible joint even at river scale.
        shapes.push({
          kind: "rect",
          x: x - 3.6,
          y: y - h / 2,
          width: 7.2,
          height: h,
          rx: 2,
          fill: color,
        });
        shapes.push({
          kind: "path",
          d: `M${x - 3} ${y}h6 M${x - 1.6} ${y - h / 2 + 2}v${h / 2 - 3}`,
          stroke: colors.face,
          strokeWidth: 1.3,
        });
      }
    }
    shapes.push({
      kind: "text",
      x: 26,
      y: 61,
      size: 12,
      fill: color,
      content: `${rank} ${suit === 1 ? "筒" : "条"}`,
    });
  }
  return { title: tileName(tile), shapes };
}
