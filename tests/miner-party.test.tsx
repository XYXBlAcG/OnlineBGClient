import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { PartyMiner } from "../src/client/miner/PartyMiner";
import { winchPainter } from "../src/client/miner/PartyWinch";

it("all four professions have distinct silhouettes and react to a score", () => {
  const looks = (["miner", "strongman", "merchant", "beastTamer"] as const).map(
    (character) => {
      const idle = renderToStaticMarkup(
        <PartyMiner character={character} happy={false} />,
      );
      const happy = renderToStaticMarkup(
        <PartyMiner character={character} happy />,
      );
      expect(idle).not.toBe(happy);
      expect(idle).toContain('class="party-head"');
      expect(idle).toContain("currentColor");
      return idle;
    },
  );
  expect(new Set(looks).size).toBe(4);
});

it("keeps the glove on the crank pin through a quarter turn and a haul", () => {
  const wheel = { setAttribute: vi.fn() },
    glove = { setAttribute: vi.fn() };
  const paint = winchPainter({
    querySelector: (selector: string) =>
      selector === "[data-spool]" ? wheel : glove,
    querySelectorAll: () => [],
  } as unknown as SVGGElement);
  paint(0.045, true);
  expect(wheel.setAttribute).toHaveBeenCalledWith("transform", "rotate(90)");
  const coordinates = () =>
    glove.setAttribute.mock.lastCall![1].match(/[-.\d]+/g).map(Number);
  expect(coordinates()[0]).toBeCloseTo(-0.66);
  expect(coordinates()[1]).toBeCloseTo(-4.25);
  paint(0, true);
  expect(coordinates()[0]).toBeCloseTo(-1.55);
  expect(coordinates()[1]).toBeCloseTo(-2.04);
  paint(0.08, false);
  expect(glove.setAttribute).toHaveBeenCalledTimes(2);
});
