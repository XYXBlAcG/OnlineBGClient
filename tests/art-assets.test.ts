import { expect, it } from "vitest";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { imageSize } from "image-size";
import sources from "../public/art/sources.json";
import { fighterArt, effectTexture } from "../src/client/art";
it("美术有唯一来源、校验和与原始授权，小型素材可覆盖全部战斗角色", () => {
  let bytes = 0;
  let expeditionBytes = 0;
  for (const source of sources) {
    const data = readFileSync(`public/art/${source.file}`);
    bytes += data.length;
    if (source.file.startsWith("expedition/")) expeditionBytes += data.length;
    expect(createHash("sha256").update(data).digest("hex")).toBe(source.sha256);
    expect(source.license).toBe("CC0-1.0");
  }
  expect(bytes).toBeLessThan(8 * 1024 * 1024);
  expect(expeditionBytes).toBeLessThan(7 * 1024 * 1024);
  for (const kind of [
    "guardian",
    "ranger",
    "alchemist",
    "beast",
    "sentinel",
    "crystal",
    "warden",
  ])
    expect(fighterArt(kind)?.url).toContain("/art/");
  expect(existsSync(`public${effectTexture("confetti")}`)).toBe(true);
});

it("远征新美术目录全部登记且尺寸记录一致", () => {
  const registered = new Map(sources.map((source) => [source.file, source]));
  for (const dir of ["voyagers", "foes", "poses", "skills"])
    for (const name of readdirSync(`public/art/expedition/${dir}`).filter(
      (file) => !file.startsWith("."),
    )) {
      const file = `expedition/${dir}/${name}`;
      const source = registered.get(file);
      expect(source, file).toBeTruthy();
      const size = imageSize(readFileSync(`public/art/${file}`));
      expect(source?.width, file).toBe(size.width);
      expect(source?.height, file).toBe(size.height);
    }
});

it("大厅与斗地主年画美术全部登记且尺寸记录一致", () => {
  const registered = new Map(sources.map((source) => [source.file, source]));
  const files = [
    "lobby-mark.svg",
    ...readdirSync("public/art/lobby")
      .filter((name) => /\.(svg|webp|png|jpe?g)$/.test(name))
      .map((name) => `lobby/${name}`),
    ...readdirSync("public/art/table/year-print")
      .filter((name) => /\.(svg|webp|png|jpe?g)$/.test(name))
      .map((name) => `table/year-print/${name}`),
  ];
  for (const file of files) {
    const source = registered.get(file);
    expect(source, file).toBeTruthy();
    const size = imageSize(readFileSync(`public/art/${file}`));
    expect(source?.width, file).toBe(size.width);
    expect(source?.height, file).toBe(size.height);
  }
});

it("扩充的像素帧和样式引用都存在，不产生运行时缺图", async () => {
  const style = JSON.parse(
    readFileSync("public/art/expedition/style.json", "utf8"),
  );
  for (const frames of Object.values(style.animations) as string[][])
    for (const file of frames)
      expect(existsSync(`public/art/expedition/${file}`)).toBe(true);
  const { expeditionItemArt } =
    await import("../src/client/expedition/item-art");
  for (const kind of [
    "damage",
    "heal",
    "block",
    "poison",
    "energy",
    "draw",
  ] as const)
    expect(
      existsSync(`public${expeditionItemArt([{ kind, amount: 1 }])}`),
    ).toBe(true);
  const css = readFileSync("src/client/expedition/world-art.css", "utf8");
  for (const match of css.matchAll(/url\('([^']+)'\)/g))
    expect(existsSync(`public${match[1]}`)).toBe(true);
});
