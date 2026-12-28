import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { OriginalGame } from "../src/client/OriginalGame";
import { Room } from "../src/domain/room";

it("renders the splendor table and three-row market without browser layout", () => {
  const room = new Room("ccbs-render", {
    kind: "ccbs",
    humans: 3,
    ai: [],
    team: false,
    training: false,
  });
  const tokens = ["甲", "乙", "丙"].map((name) => room.claim(name));
  room.seats.forEach((seat) => {
    seat.ready = true;
  });
  room.start(tokens[0]);
  vi.stubGlobal("window", globalThis);
  vi.stubGlobal("document", {
    createElement: () => ({ setAttribute: () => {}, clientWidth: 16 }),
    body: { appendChild: () => {}, removeChild: () => {} },
  });
  try {
    const html = renderToStaticMarkup(
      <OriginalGame
        snapshot={room.snapshot(tokens[0])}
        act={() => {}}
        end={() => {}}
        onReplay={() => {}}
      />,
    );
    expect(html).toContain("splendor-table");
    expect(html).toContain('data-table-region="public"');
    expect(html).toContain('data-table-region="actions"');
    expect(html).toContain('data-table-region="collection"');
    expect(html).toContain('data-guide-target="ccbs.take"');
    expect(html).not.toContain("data-ccbs-fit");
    expect((html.match(/ccbs-card-wrapper/g) || []).length).toBeGreaterThan(12);
  } finally {
    vi.unstubAllGlobals();
  }
});
