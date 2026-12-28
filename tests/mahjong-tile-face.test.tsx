import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MahjongTile } from "../src/client/mahjong/MahjongTile";
import {
  tileFace,
  tileFaceColors,
  type TileFaceShape,
} from "../src/client/mahjong/tile-face";

const texts = (face: ReturnType<typeof tileFace>) =>
  face.shapes.filter((shape) => shape.kind === "text").map((shape) => shape.content);
const ofKind = <K extends TileFaceShape["kind"]>(
  face: ReturnType<typeof tileFace>,
  kind: K,
) =>
  face.shapes.filter(
    (shape): shape is Extract<TileFaceShape, { kind: K }> => shape.kind === kind,
  );

describe("tile face spec", () => {
  it("draws 1万 as rank glyph plus 萬", () => {
    const face = tileFace(0);
    expect(face.title).toBe("一万");
    expect(texts(face)).toEqual(["一", "萬"]);
    expect(ofKind(face, "text").every((shape) => shape.fill === tileFaceColors.suits[0])).toBe(true);
  });

  it("draws 5筒 with five circles and caption", () => {
    const face = tileFace(13 * 4);
    expect(face.title).toBe("五筒");
    expect(ofKind(face, "circle")).toHaveLength(5);
    expect(texts(face)).toEqual(["5 筒"]);
    expect(ofKind(face, "circle").every((shape) => shape.stroke === tileFaceColors.suits[1])).toBe(true);
    expect(ofKind(face, "circle").every((shape) => shape.fill === tileFaceColors.face)).toBe(true);
  });

  it("draws 9条 with nine bars", () => {
    const face = tileFace(26 * 4);
    expect(face.title).toBe("九条");
    const bars = ofKind(face, "rect").filter((shape) => shape.fill === tileFaceColors.suits[2]);
    expect(bars).toHaveLength(9);
    expect(texts(face)).toEqual(["9 条"]);
  });

  it("draws honor tiles as a single glyph", () => {
    const face = tileFace(27 * 4);
    expect(face.title).toBe("东");
    expect(texts(face)).toEqual(["东"]);
    const [glyph] = ofKind(face, "text");
    expect(glyph).toMatchObject({ size: 30, fill: tileFaceColors.honor });
  });

  it("draws a back without title", () => {
    const face = tileFace(-1);
    expect(face.title).toBeUndefined();
    expect(ofKind(face, "text")).toHaveLength(0);
    expect(ofKind(face, "rect")[0].fill).toBe(tileFaceColors.backBody);
    expect(ofKind(face, "path")).toHaveLength(0);
  });

  it("marks transparent tiles with a tinted face and corner marks", () => {
    const face = tileFace(4 * 4, true);
    expect(ofKind(face, "rect")[1].fill).toBe(tileFaceColors.transparentFace);
    expect(ofKind(face, "path")).toHaveLength(1);
  });

  it("renders the spec to svg markup", () => {
    const markup = renderToStaticMarkup(<MahjongTile tile={13 * 4} transparent />);
    expect(markup).toContain("<title>五筒</title>");
    expect(markup.match(/<circle/g)).toHaveLength(5);
    expect(markup).toContain(tileFaceColors.transparentFace);
  });
});
