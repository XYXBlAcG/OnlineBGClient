import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { BattleScene } from "../src/client/expedition/BattleScene";
import { ExpeditionRules } from "../src/domain/expedition/rules";
import { ProfessionDetail } from "../src/client/expedition/ProfessionDetail";

it("电脑版按角色预演群攻和破盾，原血量及移动版不变", () => {
  const rules = new ExpeditionRules();
  const state = rules.create("forecast", [0]);
  const hero = state.heroes[0];
  hero.hand = [{ id: "s1", card: "sweep", upgradeLevel: 0 }];
  state.enemies = [0, 5].map((block) => ({
    ...state.enemies[0],
    maxHp: 30,
    hp: 30,
    block,
  }));
  const action = { type: "play", actor: 0, instance: "s1" } as const;
  const forecast = rules.preview(state, action);
  const render = (desktop: boolean) =>
    renderToStaticMarkup(
      <BattleScene
        {...{ desktop, state, forecast }}
        actor={0}
        legalTargets={[]}
        previewTarget={null}
        onPreview={() => {}}
        onActor={() => {}}
        onTarget={() => {}}
      />,
    );
  const html = render(true);
  const next = rules.apply(state, action);
  for (const enemy of next.enemies) {
    expect(html).toContain(`生命 30 到 ${enemy.hp}`);
  }
  expect(html).toContain("格挡 5 到 0");
  expect(html.match(/data-change="loss"/g)).toHaveLength(2);
  expect(state.enemies[1].hp).toBe(30);
  expect(render(false)).not.toContain("data-change=");
});

it("选职业时展示开局加成与重复牌数量", () => {
  const html = renderToStaticMarkup(
    <ProfessionDetail profession={0} openingBonus={3} />,
  );
  expect(html).toContain("51 生命");
  expect(html).toContain("打击 × 4");
  expect(html).toContain("架盾 × 3");
});
