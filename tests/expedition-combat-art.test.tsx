import { existsSync } from "node:fs";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { it, expect } from "vitest";
import {
  cards,
  heroContent,
  type CardId,
} from "../src/domain/expedition/content";
import { Room } from "../src/domain/room";
import { CombatArt } from "../src/client/expedition/ProfessionArt";
import { skillArt } from "../src/client/expedition/skill-art";
import { combatCues } from "../src/client/expedition/combat-motion";
import { expeditionMotionEvents } from "../src/client/expedition/motion-events";

it("每张牌有插画，同职业起始技能互不混淆，角色拥有独立的蓄力和出招姿势", () => {
  for (const id of Object.keys(cards) as CardId[]) {
    expect(existsSync(`public${skillArt(id)}`), id).toBe(true);
  }
  heroContent.forEach((hero, profession) => {
    const deck = new Set(hero.deck);
    expect(new Set([...deck].map(skillArt)).size, hero.name).toBe(deck.size);
    const html = renderToStaticMarkup(<CombatArt profession={profession} />);
    const files = Array.from(html.matchAll(/src="([^"]+)"/g), (m) => m[1]);
    expect(new Set(files).size).toBe(3);
    for (const file of files)
      expect(existsSync("public" + file), file).toBe(true);
  });
});

it("一次多目标攻击只蓄力一次，手牌只提供插画，生命消耗不抢走攻击目标", () => {
  const room = new Room("art-motion", {
    kind: "expedition",
    humans: 1,
    ai: [],
    team: false,
    training: false,
  });
  const token = room.claim("甲");
  room.start(token);
  room.act(token, "class", room.version, {
    type: "expedition-action",
    move: { type: "profession", profession: 0 },
  });
  if (room.state?.kind !== "expedition") throw new Error("game");
  const before = structuredClone(room.state);
  const hero = before.view.combat.heroes[0];
  hero.hand = [{ id: "c9", card: "sweep", upgradeLevel: 0 }];
  const after = structuredClone(before);
  const state = after.view.combat;
  state.heroes[0].played.push(state.heroes[0].hand.pop()!);
  state.sequence++;
  state.visuals = [
    {
      kind: "damage",
      source: 0,
      target: { side: "hero", index: 0 },
      amount: 1,
    },
    {
      kind: "damage",
      source: 0,
      target: { side: "enemy", index: 0 },
      amount: 6,
    },
    {
      kind: "damage",
      source: 0,
      target: { side: "enemy", index: 0 },
      amount: 2,
    },
    {
      kind: "block",
      source: 0,
      target: { side: "enemy", index: 1 },
      amount: 8,
    },
    { kind: "block", source: 0, target: { side: "hero", index: 0 }, amount: 4 },
  ];
  const cues = combatCues(expeditionMotionEvents(before, after, 0));
  expect(cues).toHaveLength(1);
  expect(cues[0].source).toContain("hero-0");
  expect(cues[0].card).toContain("expedition-card-c9");
  expect(cues[0].primary).toMatchObject({
    target: '[data-exp-target="enemy-0"]',
    amount: 8,
  });
  expect(cues[0].effects).toHaveLength(4);
  expect(cues[0].effects[2].absorbed).toBe(true);
  expect(cues[0].effects[3].absorbed).toBeUndefined();
  expect(expeditionMotionEvents(after, after, 0)).toEqual([]);
});
