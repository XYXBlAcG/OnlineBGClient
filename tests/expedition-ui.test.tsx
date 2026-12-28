import React from "react";
import { existsSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Room } from "../src/domain/room";
import { cards, heroContent } from "../src/domain/expedition/content";
import { ExpeditionTable } from "../src/client/expedition/ExpeditionTable";
import { ProfessionPreview } from "../src/client/expedition/ProfessionPreview";
import { professionIntro } from "../src/client/expedition/profession-intro";
import { ruinsPortrait } from "../src/client/expedition/ProfessionArt";
import { creatures, type Creature } from "../src/domain/expedition/world";

it("风蚀遗迹的敌人与首领部件均有对应的立绘", () => {
  for (const creature of Object.values(creatures) as Creature[]) {
    if (creature.biome && creature.biome !== "ruins") continue;
    for (const unit of [creature, ...(creature.parts ?? [])]) {
      const src = ruinsPortrait(unit.name);
      expect(src, unit.name).toBeTruthy();
      expect(existsSync(`public${src}`), unit.name).toBe(true);
    }
  }
  expect(ruinsPortrait("未知敌人")).toBeUndefined();
});

function professionSnapshot() {
  const room = new Room("exp-profession-ui", {
      kind: "expedition",
      humans: 1,
      ai: [],
      team: false,
      training: false,
    }),
    token = room.claim("甲");
  room.start(token);
  return room.snapshot(token);
}

function renderProfession() {
  const snapshot = professionSnapshot();
  return renderToStaticMarkup(
    <ExpeditionTable
      snapshot={snapshot}
      act={() => {}}
      replay={false}
      avatar={{ snapshot }}
      pending={false}
    />,
  );
}

it("每名职业都有玩法动词与来自自身定义的招牌技能", () => {
  const intros = heroContent.map((_, index) => professionIntro(index));
  expect(new Set(intros.map((intro) => intro.verb)).size).toBe(
    heroContent.length,
  );
  heroContent.forEach((hero, index) => {
    const intro = intros[index];
    expect(intro.verb).not.toBe("");
    expect([...hero.deck, ...hero.rewards]).toContain(intro.skill);
    expect(intro.skillName).toBe(cards[intro.skill].name);
    expect(intro.skillName).not.toBe("");
  });
  expect(intros[0]).toMatchObject({
    verb: "守护",
    skill: "protect",
    skillName: "援护",
  });
  expect(intros[5]).toMatchObject({
    verb: "祈愿",
    skill: "prayer_mend",
    skillName: "治愈祷文",
  });
});

it("职业卡直接展示动词与代表技能，桌面详情就近显示", () => {
  const html = renderProfession(),
    gridStart = html.indexOf('class="exp-professions"'),
    panelStart = html.indexOf('class="exp-profession-panel"');
  expect(gridStart).toBeGreaterThan(-1);
  expect(panelStart).toBeGreaterThan(gridStart);
  expect(html).not.toContain("exp-profession-browser");
  expect(html).not.toContain("<summary>查看职业详细信息</summary>");
  const grid = html.slice(gridStart, panelStart),
    buttons = grid.split("<button").slice(1);
  expect(buttons).toHaveLength(heroContent.length);
  heroContent.forEach((hero, index) => {
    const intro = professionIntro(index),
      markup = buttons[index];
    expect(markup).toContain(hero.name);
    const src = markup.match(/src="(\/art\/expedition\/voyagers\/[^"]+\.webp)"/)?.[1];
    expect(src, hero.name).toBeTruthy();
    expect(existsSync(`public${src}`), hero.name).toBe(true);
    expect(markup).toContain(`>${intro.verb}<`);
    expect(markup).toContain(`代表技能 · ${intro.skillName}`);
  });
  expect(buttons[0]).toContain("守护");
  expect(buttons[0]).toContain("代表技能 · 援护");
  expect(buttons[5]).toContain("祈愿");
  expect(buttons[5]).toContain("代表技能 · 治愈祷文");
  const panel = html.slice(panelStart, html.indexOf("</aside>", panelStart));
  expect(panel).toContain("查看职业详细信息");
  expect(panel).toContain('role="tablist"');
  expect((panel.match(/role="tab"/g) ?? []).length).toBe(heroContent.length);
  expect(panel).toContain('class="exp-profession-detail"');
  expect(panel).toContain(heroContent[0].title);
});

it("预览标签只切换详情内容，不改变已按下的选择状态", () => {
  const html = renderToStaticMarkup(
    <ProfessionPreview
      profession={5}
      panelId="profession-panel"
      heading="查看职业详细信息"
      headingId="profession-heading"
      onPreview={() => {}}
    />,
  );
  expect(html).toContain('aria-labelledby="profession-heading"');
  expect((html.match(/aria-selected="true"/g) ?? []).length).toBe(1);
  expect(html).toContain("祈愿师");
  expect(html).toContain("治愈祷文");
  expect(html).toContain('aria-controls="profession-panel"');
  expect(html).toContain('id="profession-panel"');
  expect(html).toContain('role="tabpanel"');
});
