import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Room } from "../src/domain/room";
import { SichuanTable } from "../src/client/mahjong/SichuanTable";

it("always renders the shared 2D mahjong table without a 3D toggle", () => {
  const room = new Room(
    "mahjong-2d-only",
    { kind: "scmj", humans: 4, ai: [], team: false, training: false },
    "mahjong-2d-only",
  );
  const tokens = [0, 1, 2, 3].map((index) => room.claim(`玩家${index}`));
  room.seats.forEach((seat) => (seat.ready = true));
  room.start(tokens[0]);
  const snapshot = room.snapshot(tokens[0]);
  const html = renderToStaticMarkup(
    <SichuanTable
      snapshot={snapshot}
      act={() => {}}
      replay={false}
      avatar={{ snapshot, replay: false }}
    />,
  );
  expect(html).not.toContain("scmj-3d");
  expect(html).not.toContain("3D 桌面");
  expect(html).toContain("scmj-board");
});
