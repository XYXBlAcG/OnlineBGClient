import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { expect, it, vi } from "vitest";
import { Room } from "../src/domain/room";
import { tileSuit } from "../src/domain/mahjong/types";
import { SichuanTable } from "../src/client/mahjong/SichuanTable";
import { MahjongOptionsControl } from "../src/client/mahjong/MahjongOptionsControl";

it("换三张阶段选中一门后只允许继续选同花色，取消后可以换一门", () => {
  const room = new Room(
      "mahjong-selection",
      { kind: "scmj", humans: 4, ai: [], team: false, training: false },
      "mahjong-selection",
    ),
    tokens = [0, 1, 2, 3].map((index) => room.claim(`玩家${index}`));
  room.seats.forEach((seat) => (seat.ready = true));
  room.start(tokens[0]);
  const snapshot = room.snapshot(tokens[0]);
  if (snapshot.state?.kind !== "scmj") throw new Error("Expected mahjong state");
  const hand = snapshot.state.view.hands[0];
  const firstSuit = hand.filter((tile) => tileSuit(tile) === 0);
  const anotherSuit = hand.find(
    (tile) => tileSuit(tile) !== 0 &&
      hand.filter((other) => tileSuit(other) === tileSuit(tile)).length >= 3,
  );
  expect(firstSuit.length).toBeGreaterThanOrEqual(3);
  expect(anotherSuit).toBeDefined();
  const submit = vi.fn();
  let table!: ReactTestRenderer;
  act(() => {
    table = create(
      <SichuanTable
        snapshot={snapshot}
        act={submit}
        replay={false}
        avatar={{ snapshot, replay: false }}
      />,
    );
  });
  const tileButton = (tile: number) => table.root.findByProps({
    "data-motion-key": `scmj-tile-${tile}`,
  });
  const confirm = () => table.root.findByProps({ "data-guide-target": "scmj.exchange" });
  expect(tileButton(anotherSuit!).props.disabled).toBe(false);
  expect(confirm().props.disabled).toBe(true);
  act(() => tileButton(firstSuit[0]).props.onClick());
  expect(tileButton(anotherSuit!).props.disabled).toBe(true);
  expect(tileButton(anotherSuit!).props["aria-label"]).toContain("换牌须同花色");
  act(() => tileButton(anotherSuit!).props.onClick());
  expect(tileButton(anotherSuit!).props["aria-pressed"]).toBe(false);
  act(() => tileButton(firstSuit[0]).props.onClick());
  expect(tileButton(anotherSuit!).props.disabled).toBe(false);
  act(() => firstSuit.slice(0, 3).forEach((tile) => tileButton(tile).props.onClick()));
  expect(confirm().props.disabled).toBe(false);
  act(() => confirm().props.onClick());
  expect(submit).toHaveBeenCalledWith({
    type: "scmj-action",
    move: { type: "exchange", tiles: firstSuit.slice(0, 3).sort((a, b) => a - b) },
  });
  act(() => table.unmount());
});

it("日本立直作为第三种麻将模式提供隐藏手牌牌桌", () => {
  const options = renderToStaticMarkup(
    <MahjongOptionsControl
      value={{ mode: "riichi", cap: 3, selfDraw: "base" }}
      onChange={() => {}}
    />,
  );
  expect(options).toContain("日本立直");
  const room = new Room(
      "mahjong-riichi",
      {
        kind: "scmj",
        humans: 4,
        ai: [],
        team: false,
        training: false,
        mahjong: { mode: "riichi", cap: 3, selfDraw: "base" },
      },
      "mahjong-riichi",
    ),
    tokens = [0, 1, 2, 3].map((index) => room.claim(`玩家${index}`));
  room.seats.forEach((seat) => (seat.ready = true));
  room.start(tokens[0]);
  const snapshot = room.snapshot(tokens[0]),
    html = renderToStaticMarkup(
      <SichuanTable
        snapshot={snapshot}
        act={() => {}}
        replay={false}
        avatar={{ snapshot, replay: false }}
      />,
    );
  expect(html).toContain("日本立直");
  expect(html).toContain("scmj-hidden-hand");
  expect(html).not.toContain("定缺：");
});
