import type { ReactNode } from "react";
import styles from "./RoundContinuation.module.css";
import type { Snapshot } from "../domain/protocol";
import type { Series } from "../domain/series";
import { roomReadiness, seatStatus } from "./room-readiness";
import { Button } from "./ui/Controls";
import { Emoji } from "./Emoji";

export function RoundContinuation({
  snapshot,
  pending,
  series,
  compact = false,
  desktop = false,
  onStart,
  onReady,
  setup,
  replies,
}: {
  snapshot: Pick<Snapshot, "seats" | "actor" | "canManage"> &
    Partial<Pick<Snapshot, "kind">>;
  pending: boolean;
  series?: Series | null;
  compact?: boolean;
  desktop?: boolean;
  onStart: () => void;
  onReady: (ready: boolean) => void;
  setup?: ReactNode;
  replies?: ReactNode;
}) {
  const readiness = roomReadiness(snapshot.seats);
  const seat = snapshot.seats[snapshot.actor];
  const canReady = seat && !seat.difficulty;
  const showScore = !compact && series && series.rounds > 0;
  const message =
    !snapshot.canManage && readiness.canStart
      ? "等待房主开始下一局"
      : canReady && !seat.ready
        ? "你还未准备"
        : readiness.message;
  return (
    <div
      className={styles.root}
      data-round-compact={compact || undefined}
      data-round-desktop={(desktop && !compact) || undefined}
    >
      {showScore && (
        <div className={styles.series} aria-label="连局战绩">
          <strong>第 {series.rounds + 1} 局准备中</strong>
          {snapshot.seats.map(
            (player, index) =>
              player.name && (
                <span key={player.id} data-status={seatStatus(player)}>
                  <Emoji
                    text={player.avatar || (player.difficulty ? "🤖" : "😊")}
                  />
                  {desktop && !player.difficulty && (
                    <small className={styles.state}>
                      {seatStatus(player) === "offline"
                        ? "离线"
                        : player.ready
                          ? "就绪"
                          : "未准备"}
                    </small>
                  )}
                  <span title={player.name}>
                    {player.name} {series.wins[index] ?? 0} 胜
                  </span>
                </span>
              ),
          )}
          {series.draws > 0 && <span>平局 {series.draws}</span>}
        </div>
      )}
      <div className={styles.actions}>
        <span role="status">{message}</span>
        {setup}
        {canReady && (
          <Button
            variant={seat.ready ? "secondary" : "primary"}
            disabled={pending}
            onClick={() => onReady(!seat.ready)}
          >
            {seat.ready ? "取消准备" : "再来一局"}
          </Button>
        )}
        {snapshot.canManage && (
          <Button
            variant="primary"
            disabled={pending || !readiness.canStart}
            onClick={onStart}
          >
            {pending ? "正在开局…" : "开始下一局"}
          </Button>
        )}
      </div>
      {replies}
    </div>
  );
}
