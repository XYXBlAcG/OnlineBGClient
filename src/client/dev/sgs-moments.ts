import type { SgsView } from "../../domain/types";
import { heroName, skillName } from "../../domain/terms";
import { UpstreamRuntime } from "../../upstream/runtime";

const runtime = new UpstreamRuntime();
const { XP: role, PR: stage, Sp, D7 } = runtime.load(8655);
const rules = runtime.load(5051);
const names = new Map<number, string>([
  [role.ZHU, "主公"],
  [role.ZHONG, "忠臣"],
  [role.FAN, "反贼"],
  [role.NEI, "内奸"],
]);
export function identity(id: number) {
  return names.get(id);
}

// A player at zero health can still be rescued. Never read the user's
// manual identity guesses or expose the other roles at the final reveal.
export function revealedSeats(before: SgsView, view: SgsView) {
  if (before.stage !== stage.PLAY || view.stage !== stage.PLAY) return [];
  return before.alivePlayerIds.filter(
    (seat) =>
      !view.alivePlayerIds.includes(seat) &&
      before.roles[seat] === -1 &&
      identity(view.roles[seat]) !== undefined,
  );
}

export function publicSkills(view: SgsView) {
  const seen = new Map<number, string>();
  for (const card of view.showCards) {
    if (!Array.isArray(card.skills)) continue;
    for (const id of card.skills) {
      if (!Number.isInteger(id)) continue;
      // Some public skill records (e.g. 天妒) contain only the recipient.
      // Check the public skill list as well before attributing a transfer.
      const owner = [card.fromPlayerPos, card.toPlayerPos].find(
        (pos) => pos && view.heroSkills[pos - 1]?.includes(id),
      );
      if (owner) seen.set(owner - 1, skillName(id));
    }
  }
  return seen;
}

// Team modes are identified by the real rule table rather than by the
// player count, and team membership is read from the actual roles.
function isTeam(view: SgsView) {
  return rules.bg(view.rule, view.hero.length)[Sp.MODE] === D7.TEAM_MODE;
}

function summary(
  view: SgsView,
  winners: Array<{ seat: number; name: string }>,
) {
  if (!winners.length) return "本局结束";
  const known = winners.every(
    ({ seat }) => identity(view.roles[seat]) !== undefined,
  );
  if (!known) return "本局结束";
  if (view.hero.length === 2) {
    return winners.length === 1 ? winners[0].name + "获胜" : "本局结束";
  }
  if (isTeam(view)) {
    const fan = winners.filter(
      ({ seat }) => view.roles[seat] === role.FAN,
    ).length;
    if (fan === winners.length) return "反贼方获胜";
    if (fan === 0) return "主忠方获胜";
    return "本局结束";
  }
  if (
    winners.some(
      ({ seat }) =>
        view.roles[seat] === role.ZHU || view.roles[seat] === role.ZHONG,
    )
  )
    return "主忠方获胜";
  if (winners.some(({ seat }) => view.roles[seat] === role.FAN))
    return "反贼方获胜";
  if (winners.some(({ seat }) => view.roles[seat] === role.NEI))
    return "内奸获胜";
  return "本局结束";
}

export function outcome(view: SgsView, actor: number) {
  if (view.stage !== stage.FINISH) return null;
  const rows = view.hero.map((id, seat) => ({
    seat,
    id,
    name: heroName(id),
    role: identity(view.roles[seat]),
    alive: view.alivePlayerIds.includes(seat),
    won: view.winners.includes(seat),
  }));
  const winners = rows.filter((row) => row.won);
  const mine = actor >= 0 ? rows[actor] : undefined;
  const won = mine?.won;
  // Spectators and replay viewers have no seat, so they must never see a
  // personal defeat. Only a real participant can lose.
  const title = !winners.length
    ? "平局"
    : mine
      ? won
        ? "胜利"
        : "战败"
      : "对局结束";
  return {
    rows,
    won,
    title,
    summary: summary(view, winners),
  };
}
