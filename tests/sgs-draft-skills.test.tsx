import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { SgsDraftSkills } from "../src/client/dev/SgsDraftSkills";
import { HeroGuides } from "../src/domain/hero-guide";
import type { HeroGuide } from "../src/domain/hero-guide";

function realHero(name: string): HeroGuide {
  const hero = new HeroGuides()
    .all()
    .find((item) => item.name === name);
  if (!hero) throw new Error(`未找到武将：${name}`);
  return hero;
}

function render(hero: HeroGuide): string {
  return renderToStaticMarkup(<SgsDraftSkills hero={hero} />);
}

function articles(html: string): string[] {
  return html.match(/<article\b[\s\S]*?<\/article>/g) ?? [];
}

describe("SgsDraftSkills", () => {
  it.each(["刘备", "司马懿"])(
    "按顺序渲染%s的全部技能与折叠示例",
    (name) => {
      const hero = realHero(name);
      const html = render(hero);
      const section = html.match(/<section[^>]*>/)?.[0] ?? "";

      expect(section).toContain('aria-label="武将技能"');
      expect(section).toContain('data-sgs-draft-skills=""');
      expect(section).not.toContain(hero.name);
      expect(section).not.toContain(hero.faction);
      expect(section).not.toContain(String(hero.health));
      expect(html.match(/<h3\b/g)).toHaveLength(hero.skills.length);

      const items = articles(html);
      expect(items).toHaveLength(hero.skills.length);

      hero.skills.forEach((skill, index) => {
        const item = items[index];
        expect(item).toContain('<h3 data-sgs-skill-name="">');
        expect(item).toContain(skill.name);
        expect(item).toContain('<span data-sgs-skill-trigger="">');
        expect(item).toContain(skill.trigger);
        expect(item).toContain('<p data-sgs-skill-effect="">');
        expect(item).toContain(skill.effect);
        expect(item).toContain('<details data-sgs-skill-example="">');
        expect(item).toContain("<summary>示例</summary>");
        expect(item).toContain('<p data-sgs-skill-example-text="">');
        expect(item).toContain(skill.example);
        expect(item).not.toMatch(/<details[^>]*\bopen\b/);
      });
    },
  );

  it("无技能武将只渲染空容器", () => {
    const hero: HeroGuide = {
      id: 0,
      name: "无技能武将",
      faction: "群",
      health: 4,
      skills: [],
    };
    const html = render(hero);

    expect(html).toContain('aria-label="武将技能"');
    expect(html).not.toContain("<article");
    expect(html).not.toContain("<details");
    expect(html).not.toContain(hero.name);
    expect(html).not.toContain(hero.faction);
    expect(html).not.toContain(String(hero.health));
  });
});
