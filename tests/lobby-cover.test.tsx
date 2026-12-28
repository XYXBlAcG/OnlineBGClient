import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { GameLibrary } from "../src/client/lobby/GameLibrary";
import { LibraryArt } from "../src/client/lobby/LibraryArt";
import {
  libraryCatalogue,
  libraryEntries,
} from "../src/client/lobby/library-entries";

it("大厅每个入口都有独立的装饰插画，外部 SVG 必须随包提供", () => {
  for (const kind of libraryEntries) {
    const html = renderToStaticMarkup(<LibraryArt kind={kind} />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain(`data-illustration="${kind}"`);
    expect(html).not.toMatch(/<button|tabindex=/i);
    for (const [, path] of html.matchAll(/<img[^>]*src="([^"]+)"/g)) {
      expect(path).toBe(`/art/lobby/${kind}.svg`);
      const svg = readFileSync(`public${path}`, "utf8");
      expect(svg).toContain('viewBox="0 0 320 180"');
      expect(svg).not.toMatch(/<script|<foreignObject|href="(?!#)/i);
    }
  }
});

it("切换游戏和收藏使用独立的按键，场景图不改变游戏名称或选择状态", () => {
  const html = renderToStaticMarkup(
    <GameLibrary
      selected="miner"
      recent={["uno"]}
      favorites={["sgs"]}
      onSelect={() => {}}
      onFavorite={() => {}}
    />,
  );
  for (const kind of libraryEntries) {
    expect(html).toContain(`aria-label="选择${libraryCatalogue[kind].name}"`);
  }
  expect(html).toContain('aria-label="选择黄金矿脉" aria-pressed="true"');
  expect(html).toContain('aria-label="取消收藏三国杀" aria-pressed="true"');
  expect(html).toContain('aria-label="选择三国杀" aria-pressed="false"');
  expect(html.indexOf('data-illustration="uno"')).toBeLessThan(
    html.indexOf('data-illustration="arcade"'),
  );
});

it("三国杀大厅使用独立的插画封面", () => {
  const html = renderToStaticMarkup(<LibraryArt kind="sgs" />);
  expect(html).toContain('/art/lobby/sgs.svg');
  expect(html).not.toContain("portraits.webp");
});
