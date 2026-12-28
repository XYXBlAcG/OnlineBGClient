import type { Snapshot } from "../../domain/protocol";
import "./uno-table.css";

export function UnoResultHeading({
  snapshot,
}: {
  snapshot: Pick<Snapshot, "actor" | "seats" | "state">;
}) {
  const { state, actor, seats } = snapshot;
  if (state?.kind !== "uno") return <strong>对局已结束</strong>;
  const { teamMode, teams, teamWinner, playerFinish } = state.view;
  const place = playerFinish[actor];
  const winner = seats[playerFinish.indexOf(1)]?.name;
  const team = teamWinner === 0 ? "红队" : "蓝队";
  const title = teamMode && teamWinner != null
    ? teams?.[actor] === teamWinner ? "你们赢了" : team + "获胜"
    : place === 1 ? "你赢了"
    : place ? "第 " + place + " 名"
    : winner ? winner + "获胜" : "对局已结束";
  return (
    <strong className="uno-result-heading">
      <span className="uno-result-emblem" aria-hidden="true">✦</span>
      {title}
    </strong>
  );
}
