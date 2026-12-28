import type { GameSnapshot } from "../OriginalGame";
import type { UnoView } from "../../domain/types";

type SeatName = { name: string };

export type UnoTeamMember = {
  actor: number;
  name: string;
  count: number;
  finished: boolean;
  self: boolean;
  mate: boolean;
};

export type UnoTeamStatus = {
  team: 0 | 1;
  label: string;
  self: boolean;
  members: UnoTeamMember[];
};

// Team state is also used by the table layout, so keep the shape pure and
// independent of DOM measurement.
export function teamRoster(
  view: UnoView,
  seats: readonly SeatName[],
  actor: number,
): UnoTeamStatus[] {
  const own = actor >= 0 ? view.teams?.[actor] : undefined;
  return ([0, 1] as const).map((team) => ({
    team,
    label: team === 0 ? "红队" : "蓝队",
    self: own === team,
    members: seats.flatMap((seat, index) => {
      if (view.teams?.[index] !== team) return [];
      return [
        {
          actor: index,
          name: seat.name || "玩家",
          count: view.playerCards[index]?.length ?? 0,
          finished: Boolean(view.playerFinish[index]),
          self: index === actor,
          mate: actor >= 0 && index !== actor && own === team,
        },
      ];
    }),
  }));
}

export function UnoTeamPanel({
  view,
  snapshot,
}: {
  view: UnoView;
  snapshot: GameSnapshot;
}) {
  if (!view.teamMode) return null;
  const roster = teamRoster(view, snapshot.seats, snapshot.actor);
  return (
    <section className="uno-team-panel" aria-label="UNO 队伍状态">
      {roster.map((team) => (
        <div
          key={team.team}
          className={team.team === 0 ? "red" : "blue"}
          data-guide-target="uno.team"
          data-guide-id={team.team}
          data-self={team.self || undefined}
        >
          <strong>{team.label}</strong>
          <span className="uno-team-members">
            {team.members.map((member) => {
              const count = member.finished ? "已出完" : member.count + " 张";
              return (
                <span
                  key={member.actor}
                  className="uno-team-member"
                  data-self={member.self || undefined}
                  data-mate={member.mate || undefined}
                  data-out={member.finished || undefined}
                  title={member.name + " " + count}
                  aria-label={member.name + " " + count}
                >
                  <span>{member.self ? "你" : member.name}</span>
                  <b>{member.finished ? "完" : member.count}</b>
                </span>
              );
            })}
          </span>
        </div>
      ))}
    </section>
  );
}
