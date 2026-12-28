import type { HeroGuide } from "../../domain/hero-guide";

export function SgsDraftSkills({ hero }: { hero: HeroGuide }) {
  // 以武将 id 作为 key，切换武将时重建原生 details，重置展开状态。
  return (
    <section key={hero.id} aria-label="武将技能" data-sgs-draft-skills="">
      {hero.skills.map((skill) => (
        <article key={skill.name} data-sgs-skill="">
          <h3 data-sgs-skill-name="">
            {skill.name}
            <span data-sgs-skill-trigger="">{skill.trigger}</span>
          </h3>
          <p data-sgs-skill-effect="">{skill.effect}</p>
          <details data-sgs-skill-example="">
            <summary>示例</summary>
            <p data-sgs-skill-example-text="">{skill.example}</p>
          </details>
        </article>
      ))}
    </section>
  );
}
