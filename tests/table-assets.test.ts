import { readFileSync, existsSync } from "node:fs";
import { expect, it } from "vitest";
import { imageSize } from "image-size";
import sources from "../public/art/sources.json";

const expected = [
  ["table/paper-grain.webp", 512, 512],
  ["table/wood-grain.webp", 512, 512],
  ["table/felt-weave.webp", 512, 512],
] as const;

it("首批牌桌表面资产存在、为 WebP 且尺寸正确", () => {
  for (const [file, width, height] of expected) {
    const path = `public/art/${file}`;
    expect(existsSync(path)).toBe(true);
    const bytes = readFileSync(path);
    expect(bytes.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(bytes.subarray(8, 12).toString("ascii")).toBe("WEBP");
    expect(imageSize(bytes)).toMatchObject({ type: "webp", width, height });
    expect(sources.some((source) => source.file === file)).toBe(true);
  }
});
