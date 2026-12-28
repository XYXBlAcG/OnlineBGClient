import {
  cards,
  heroContent,
  type CardId,
} from "../../domain/expedition/content";

export interface ProfessionIntro {
  verb: string;
  skill: CardId;
  skillName: string;
}

const intros: readonly { name: string; verb: string; skill: CardId }[] = [
  { name: "铁卫", verb: "守护", skill: "protect" },
  { name: "游侠", verb: "标记", skill: "mark" },
  { name: "炼术师", verb: "腐蚀", skill: "alchemy_venom" },
  { name: "机巧师", verb: "架炮", skill: "machine_turret" },
  { name: "星象师", verb: "蓄能", skill: "star_echo" },
  { name: "祈愿师", verb: "祈愿", skill: "prayer_mend" },
  { name: "渊行者", verb: "续航", skill: "abyss_mend" },
  { name: "契刃客", verb: "燃血", skill: "covenant_oath" },
  { name: "骰术师", verb: "掷骰", skill: "dice_shot" },
];

export function professionIntro(index: number): ProfessionIntro {
  const hero = heroContent[index] ?? heroContent[0],
    preset =
      intros.find((item) => item.name === hero.name) ??
      intros[index] ??
      intros[0],
    offered = new Set<CardId>([...hero.deck, ...hero.rewards]),
    skill = offered.has(preset.skill)
      ? preset.skill
      : (hero.rewards[0] ?? hero.deck[0] ?? preset.skill);
  return {
    verb: preset.verb,
    skill,
    skillName: cards[skill]?.name ?? skill,
  };
}
