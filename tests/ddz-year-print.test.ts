import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { ddzCardRank } from "../src/client/ddz/hand-layout";

it("keeps all 54 year-print faces at the upstream offsets, including the reversed joker IDs", () => {
  const css = readFileSync("public/upstream/ddz.css", "utf8");
  const deck = readFileSync("public/art/table/year-print/deck.svg", "utf8");
  const faces = new Set<string>();
  for (let id = 1; id <= 54; id++) {
    const rule = css.match(
      new RegExp(`ddz-poker-${id}\\{background-position:-(\\d+)px -(\\d+)px`),
    );
    expect(rule).toBeTruthy();
    const rank = ddzCardRank(id);
    const face =
      rank === 54
        ? "big"
        : rank === 53
          ? "small"
          : "DCHS"[Math.floor((id - 1) / 13)] +
            ({ 11: "J", 12: "Q", 13: "K", 14: "A", 15: "2" }[rank] ??
              String(rank));
    expect(deck).toContain(
      `id="card-${id}-${face}" transform="translate(${rule![1]} ${rule![2]})`,
    );
    faces.add(face);
  }
  expect(faces.size).toBe(54);
  expect(deck).not.toContain('id="card-0-');
  // Scale the centre ornament about the middle of its 200 × 284 face.
  const facesWithArt = deck.split('<g id="card-').slice(1);
  expect(facesWithArt).toHaveLength(54);
  for (const face of facesWithArt) {
    expect(face).toContain('transform="translate(100 142) scale(.68) translate(-100 -142)"');
  }
});
