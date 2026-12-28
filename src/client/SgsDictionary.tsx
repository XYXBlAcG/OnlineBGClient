import { useMemo, useState } from "react";
import { HeroGuides } from "../domain/hero-guide";
import { cardNames, skillNames } from "../domain/terms";
import { UpstreamRuntime } from "../upstream/runtime";
import { HeroDescription } from "./HeroSurface";
import { SearchField } from "./ui/Controls";

export function SgsDictionary() {
  const [query, setQuery] = useState("");
  const { heroes, skills, cards } = useMemo(() => {
    const dictionary = new UpstreamRuntime();
    const skillDictionary = dictionary.load(1983).H;
    const describeCard = dictionary.load(8280).zd;
    return {
      heroes: new HeroGuides().all(),
      skills: skillNames.map((name, id) => ({ name, text: skillDictionary[id][1] })),
      cards: cardNames.map((name, id) => ({ name, text: describeCard(id) })),
    };
  }, []);
  const term = query.trim().toLowerCase();
  const includes = (value: string) => value.toLowerCase().includes(term);
  const matchingHeroes = heroes.flatMap((hero) => {
    if (!term || includes(hero.name) || includes(hero.faction)) return [hero];
    const matchingHeroSkills = hero.skills.filter((skill) => includes(skill.name));
    return matchingHeroSkills.length ? [{ ...hero, skills: matchingHeroSkills }] : [];
  });
  const matchingSkills = term ? skills.filter(({ name, text }) => includes(name) || includes(text)) : skills;
  const matchingCards = term ? cards.filter(({ name, text }) => includes(name) || includes(text)) : cards;
  const entries = [
    { label: "技能", matches: matchingSkills },
    { label: "卡牌", matches: matchingCards },
  ];
  if (term && matchingCards.some(({ name }) => name.toLowerCase() === term)) entries.reverse();

  return (
    <section className="dictionary sgs-dictionary">
      <header className="sgs-dictionary-heading">
        <h2>三国杀术语</h2>
        <SearchField
          label="搜索武将、技能或卡牌"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </header>
      {term && !matchingHeroes.length && !matchingSkills.length && !matchingCards.length && (
        <p role="status">未找到相关条目</p>
      )}
      {matchingHeroes.length > 0 && (
        <details key={term ? "heroes-search" : "heroes"} open>
          <summary>武将</summary>
          <div className="terms-grid">
            {matchingHeroes.map((hero) => <HeroDescription key={hero.id} hero={hero} />)}
          </div>
        </details>
      )}
      {entries.map(({ label, matches }) =>
        matches.length > 0 && (
          <details key={label + (term ? "-search" : "")} open={term ? true : undefined}>
            <summary>{label}</summary>
            {matches.map(({ name, text }, index) => (
              <p key={index}><strong>{name}</strong> · {text}</p>
            ))}
          </details>
        ),
      )}
    </section>
  );
}
