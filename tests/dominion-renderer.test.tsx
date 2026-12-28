import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Room } from "../src/domain/room";
import { cardDefinition, type CardId } from "../src/domain/dominion/cards";
import { DominionCard } from "../src/client/dominion/DominionCard";
import { OriginalGame } from "../src/client/OriginalGame";
const cardMarkup = (html: string, card: string) =>
  [
    ...html.matchAll(
      new RegExp(
        `<article[^>]*data-card-id="${card}"[^>]*>[\\s\\S]*?</article>`,
        "g",
      ),
    ),
  ].map((match) => match[0]);
const effectCells = (markup: string) =>
  [
    ...markup.matchAll(
      /data-effect="([^"]+)"[^>]*>\s*<span[^>]*class="dominion-card-effect-label"[^>]*>([^<]+)<\/span>\s*<b[^>]*class="dominion-card-effect-value"[^>]*>([^<]+)<\/b>/g,
    ),
  ].map(([, key, label, value]) => ({ key, label, value }));
const expectedEffects = (card: CardId) => {
  const info = cardDefinition(card);
  const cell = (key: string, label: string, value?: number) => ({
    key,
    label,
    value: value && value > 0 ? `+${value}` : `${value ?? 0}`,
  });
  return [
    cell("cards", "加牌", info.cards),
    cell("actions", "行动", info.actions),
    cell("buys", "购买", info.buys),
    cell("coins", "金币", info.coins ?? info.value),
  ];
};
it("renders a themed Dominion table, card details and live legal actions without leaking opposing hands", () => {
  const room = new Room("dominion-table", {
    kind: "dominion",
    humans: 2,
    ai: [],
    team: false,
    training: false,
  });
  const first = room.claim("甲"),
    second = room.claim("乙");
  room.setReady(second, true);
  room.start(first);
  const html = renderToStaticMarkup(
    <OriginalGame
      snapshot={room.snapshot(first)}
      act={() => {}}
      end={() => {}}
    />,
  );
  expect(html).toContain('aria-label="领土牌桌"');
  expect(html).toContain('data-guide-target="dominion.supply"');
  expect(html).toContain("打出全部财宝");
  expect(html).toContain("民兵");
  const replay = renderToStaticMarkup(
    <OriginalGame
      snapshot={room.snapshot(first)}
      act={() => {}}
      end={() => {}}
      replay
    />,
  );
  expect(replay).not.toContain("结束游戏");
  expect(replay).not.toContain("打出全部财宝");
});

it("limits hand effects and supply gains to their respective card surfaces", () => {
  const room = new Room("dom-surfaces", {
    kind: "dominion",
    humans: 2,
    ai: [],
    team: false,
    training: false,
  });
  const first = room.claim("甲"),
    second = room.claim("乙");
  room.setReady(second, true);
  room.start(first);
  const snapshot = room.snapshot(first);
  if (snapshot.state?.kind !== "dominion") throw new Error("Wrong table");
  const view = snapshot.state.view;
  view.players[0].hand = ["village"];
  const render = () =>
    renderToStaticMarkup(
      <OriginalGame snapshot={snapshot} act={() => {}} end={() => {}} />,
    );
  view.prompt = {
    kind: "chapel",
    actor: 0,
    cards: ["village"],
    count: 0,
    title: "废除手牌",
  };
  const chapel = render();
  const villageCards = (html: string) =>
    [
      ...html.matchAll(
        /<article[^>]*data-card-id="village"[^>]*><button([^>]*)>/g,
      ),
    ].map((match) => match[1]);
  expect(villageCards(chapel)[0]).toContain("disabled");
  expect(villageCards(chapel).at(-1)).not.toContain("disabled");
  view.prompt = {
    kind: "gain",
    actor: 0,
    cards: [],
    limit: 4,
    title: "获得一张牌",
  };
  const gain = render();
  expect(villageCards(gain)[0]).not.toContain("disabled");
  expect(villageCards(gain).at(-1)).toContain("disabled");
  expect(gain).toContain("牌库与记录");
});
it("separates the circular avatar from the player summary and opts client tables into shared controls", () => {
  const room = new Room("dom-player-ui", {
    kind: "dominion",
    humans: 2,
    ai: [],
    team: false,
    training: false,
  });
  const first = room.claim("名字应完整显示"),
    second = room.claim("乙");
  room.setReady(second, true);
  room.start(first);
  const html = renderToStaticMarkup(
    <OriginalGame
      snapshot={room.snapshot(first)}
      act={() => {}}
      end={() => {}}
    />,
  );
  expect(html).toContain('data-renderer="client"');
  expect(html).toContain('class="dominion-player-info"');
  expect(html).toContain('class="dominion-player-name">名字应完整显示');
  const avatar = html.match(
    /<button[^>]*data-game-avatar="0"[\s\S]*?<\/button>/,
  )?.[0];
  expect(avatar).toBeDefined();
  expect(avatar).not.toContain("game-avatar-name");
  expect(avatar).not.toContain("手牌");
});
it("shows fixed 加牌/行动/购买/金币 rows on supply cards so actions compare without opening details", () => {
  const room = new Room("dom-effects", {
    kind: "dominion",
    humans: 2,
    ai: [],
    team: false,
    training: false,
  });
  const first = room.claim("甲"),
    second = room.claim("乙");
  room.setReady(second, true);
  room.start(first);
  const html = renderToStaticMarkup(
    <OriginalGame snapshot={room.snapshot(first)} act={() => {}} end={() => {}} />,
  );
  for (const id of [
    "cellar",
    "market",
    "militia",
    "moat",
    "smithy",
    "village",
  ] as CardId[]) {
    const cards = cardMarkup(html, id);
    expect(cards).toHaveLength(1);
    expect(effectCells(cards[0])).toEqual(expectedEffects(id));
    expect(cards[0]).toContain(cardDefinition(id).text);
    expect(cards[0]).not.toContain("dominion-card-text");
  }
  expect(
    effectCells(cardMarkup(html, "village")[0]).map((cell) => cell.value),
  ).toEqual(["+1", "+2", "0", "0"]);
  expect(
    effectCells(cardMarkup(html, "smithy")[0]).map((cell) => cell.value),
  ).toEqual(["+3", "0", "0", "0"]);
  expect(
    effectCells(cardMarkup(html, "market")[0]).map((cell) => cell.value),
  ).toEqual(["+1", "+1", "+1", "+1"]);
  expect(
    effectCells(cardMarkup(html, "moat")[0]).map((cell) => cell.value),
  ).toEqual(["+2", "0", "0", "0"]);
  expect(cardMarkup(html, "cellar")[0]).toContain("另有效果");
  expect(cardMarkup(html, "moat")[0]).toContain("反应");
  expect(cardMarkup(html, "moat")[0]).not.toContain("另有效果");
  expect(cardMarkup(html, "militia")[0]).toContain("攻击");
  expect(cardMarkup(html, "militia")[0]).not.toContain("另有效果");
  expect(cardMarkup(html, "market")[0]).not.toContain("另有效果");
  expect(html).not.toContain("dominion-card-text");
});
it("derives treasure value, victory points and effect-only hints from card definitions", () => {
  const copper = renderToStaticMarkup(<DominionCard card="copper" />);
  expect(copper).toContain("财宝");
  expect(effectCells(copper).map((cell) => cell.value)).toEqual([
    "0",
    "0",
    "0",
    "+1",
  ]);
  expect(copper).toContain(`title="${cardDefinition("copper").text}"`);
  for (const [card, points] of [
    ["estate", "分值 1"],
    ["duchy", "分值 3"],
    ["province", "分值 6"],
    ["curse", "分值 -1"],
  ] as const) {
    const html = renderToStaticMarkup(<DominionCard card={card} />);
    expect(effectCells(html).map((cell) => cell.value)).toEqual([
      "0",
      "0",
      "0",
      "0",
    ]);
    expect(html).toContain(points);
    expect(html).toContain(cardDefinition(card).text);
  }
  const gardens = renderToStaticMarkup(<DominionCard card="gardens" />);
  expect(effectCells(gardens).map((cell) => cell.value)).toEqual([
    "0",
    "0",
    "0",
    "0",
  ]);
  expect(gardens).toContain("胜利 · 另有效果");
  expect(gardens).toContain(cardDefinition("gardens").text);
});
it("keeps small hand cards compact while supply cards carry the effect summary", () => {
  const room = new Room("dom-small-summary", {
    kind: "dominion",
    humans: 2,
    ai: [],
    team: false,
    training: false,
  });
  const first = room.claim("甲"),
    second = room.claim("乙");
  room.setReady(second, true);
  room.start(first);
  const snapshot = room.snapshot(first);
  if (snapshot.state?.kind !== "dominion") throw new Error("Wrong table");
  snapshot.state.view.players[0].hand = ["village"];
  const html = renderToStaticMarkup(
    <OriginalGame snapshot={snapshot} act={() => {}} end={() => {}} />,
  );
  const cards = cardMarkup(html, "village");
  expect(cards).toHaveLength(2);
  const hand = cards.find((card) => card.includes("is-small"));
  const supply = cards.find((card) => !card.includes("is-small"));
  expect(hand).toBeDefined();
  expect(supply).toBeDefined();
  expect(effectCells(supply!)).toEqual(expectedEffects("village"));
  expect(effectCells(hand!)).toEqual([]);
  expect(hand).toContain('aria-label="打出村庄"');
  expect(hand).toContain(cardDefinition("village").text);
  expect(supply).toContain('aria-label="剩余 10 张"');
  expect(supply).toMatch(/<button[^>]*disabled/);
});
it("renders Dominion effect choices without repeating the prompt title", () => {
  const room = new Room("dom-choice-labels", {
    kind: "dominion",
    humans: 2,
    ai: [],
    team: false,
    training: false,
  });
  const first = room.claim("甲"),
    second = room.claim("乙");
  room.setReady(second, true);
  room.start(first);
  const snapshot = room.snapshot(first);
  if (snapshot.state?.kind !== "dominion") throw new Error("Wrong table");
  const actor = snapshot.actor;
  const view = snapshot.state.view;
  view.players[actor].hand = ["cellar", "copper"];
  view.prompt = {
    kind: "cellar",
    actor,
    cards: ["cellar", "copper"],
    count: 0,
    title: "地窖：选择弃牌，完成后换牌",
  };
  const html = renderToStaticMarkup(
    <OriginalGame snapshot={snapshot} act={() => {}} end={() => {}} />,
  );
  const choices =
    html.match(/<div class="dominion-choice-actions">([\s\S]*?)<\/div>/)?.[1] ??
    "";
  const labels = [...choices.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map(
    (match) => match[1],
  );
  expect(labels).toEqual(["地窖", "铜币", "完成／跳过"]);
  expect(html).toContain("地窖：选择弃牌，完成后换牌");
});
