import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { OriginalGame } from "../src/client/OriginalGame";
import { Room } from "../src/domain/room";

it("renders three poison pots safely on the server", () => {
  const room = new Room("poison-render", {
    kind: "dy",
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
    expect(html).toContain('class="poison-pots"');
    expect((html.match(/data-guide-target="dy\.pot"/g) || []).length).toBe(3);
    expect(html).toContain('data-guide-id="2"');
    expect(html).toContain('data-table-region="hand"');
    expect(html).not.toContain("data-dy-pot=");
  } finally {
    vi.unstubAllGlobals();
  }
});
