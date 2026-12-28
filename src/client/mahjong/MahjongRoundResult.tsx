import type { MahjongView } from "../../domain/mahjong/types";
import { mahjongModeNames } from "../../domain/mahjong/types";
import type { Snapshot } from "../../domain/protocol";
import "./mahjong.css";

export function MahjongRoundResult({
  snapshot,
  view,
}: {
  snapshot: Pick<Snapshot, "seats" | "actor">;
  view: MahjongView;
}) {
  const names = snapshot.seats.map((seat, index) => seat.name || `玩家 ${index + 1}`);
  return (
    <section className="scmj-round-summary" aria-label="本局结算">
      <header>
        <p>{mahjongModeNames[view.options.mode ?? "sichuan"]}</p>
        <h2>本局结算</h2>
        <p>{view.finishedReason || "对局已结束"}</p>
      </header>
      <ol className="scmj-round-scores">
        {names.map((name, index) => {
          const place = view.wins.findIndex((win) => win.player === index);
          const score = view.scores[index];
          return (
            <li key={index}>
              <span>
                <strong>{name}</strong>
                {index === snapshot.actor && name !== "我" && <small> · 你</small>}
              </span>
              {place >= 0 && <small>{view.riichi ? "已和牌" : `第 ${place + 1} 家胡牌`}</small>}
              <b>{score > 0 ? "+" : ""}{score} 分</b>
            </li>
          );
        })}
      </ol>
      {view.payments.length > 0 && (
        <details className="scmj-round-details">
          <summary>结算明细</summary>
          <ul>
            {view.payments.map((payment, index) => (
              <li key={index}>
                {names[payment.from]} → {names[payment.to]} · {payment.amount} 分 · {payment.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
