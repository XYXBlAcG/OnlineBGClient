import type { Action, SgsView } from "../../domain/types";
import { HeroGuides, type HeroGuide } from "../../domain/hero-guide";
import { UpstreamRuntime } from "../../upstream/runtime";
import type { GameSnapshot } from "../OriginalGame";

export interface DraftChoice {
  hero: HeroGuide;
  action: Action;
}

export interface DraftModel {
  title: string;
  status: string;
  choices: DraftChoice[];
  chosen: HeroGuide | undefined;
}

const runtime = new UpstreamRuntime();
const { XP, PR, Sp, D7 } = runtime.load(8655);
const rules = runtime.load(5051);
const sharedPool = (view: SgsView) =>
  rules.bg(view.rule, view.hero.length)[Sp.MODE] === D7.TEAM_MODE;

// Only the lord is public in identity games. In team games a player
// can see their own teammates. Spectators have no team.
export function draftSeat(view: SgsView, actor: number, index: number) {
  const team = sharedPool(view);
  const lord = view.roles[index] === XP.ZHU && !team;
  const ally =
    team &&
    actor >= 0 &&
    (view.roles[index] === XP.FAN) === (view.roles[actor] === XP.FAN);
  const visible =
    view.hero[index] > 0 && (lord || ally) && rules.ri(view, actor + 1, index);
  return {
    lord,
    ally,
    name: visible ? guides.get(view.hero[index]).name : undefined,
  };
}
const guides = new HeroGuides();
const roles = new Map<number, string>([
  [XP.ZHU, "主公"],
  [XP.ZHONG, "忠臣"],
  [XP.FAN, "反贼"],
  [XP.NEI, "内奸"],
]);

export function isDraft(snapshot: GameSnapshot) {
  return (
    snapshot.state?.kind === "sgs" &&
    [PR.CHOOSE0, PR.CHOOSE1].includes(snapshot.state.view.stage)
  );
}

export function draftModel(snapshot: GameSnapshot): DraftModel {
  const { actor, state } = snapshot;
  const empty = { choices: [], chosen: undefined };
  if (state?.kind !== "sgs" || !isDraft(snapshot))
    return { ...empty, title: "选将", status: "选将结束" };

  const view = state.view;
  const opening = view.stage === PR.CHOOSE0;
  const title = opening ? "主公选将" : "选择武将";
  const waiting = opening ? "等待主公选将" : "等待各方选将";
  if (actor < 0 || !snapshot.seats[actor])
    return { ...empty, title, status: "旁观中，" + waiting };

  const role = view.roles[actor];
  const lord = role === XP.ZHU;
  const heroId = view.hero[actor];
  const chosen =
    heroId > 0
      ? { ...guides.get(heroId), health: view.playerBlood[actor] }
      : undefined;
  const choices =
    chosen || snapshot.finished
      ? []
      : (snapshot.candidates ?? []).flatMap(({ action }) => {
          if (action.type !== "sgs-hero") return [];
          const hero = guides.get(action.hero);
          return [
            {
              hero: lord ? { ...hero, health: hero.health + 1 } : hero,
              action,
            },
          ];
        });

  const team = sharedPool(view) && snapshot.seats.length > 2;
  const identity =
    snapshot.seats.length === 2 ? "" : team && lord ? "大忠" : roles.get(role);
  const status = chosen
    ? `已确认${chosen.name}，等待其他玩家`
    : snapshot.paused
      ? "等待玩家重新连接"
      : snapshot.seats[actor].autoplay
        ? "正在托管选将"
        : choices.length
          ? team
            ? "与队友共选武将"
            : snapshot.seats.length === 2
              ? "双人对决"
              : lord
                ? "体力上限加一"
                : ""
          : waiting;
  return {
    title,
    status: identity
      ? [`身份：${identity}`, status].filter(Boolean).join("　")
      : status,
    choices,
    chosen,
  };
}
