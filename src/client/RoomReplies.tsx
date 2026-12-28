import type { Snapshot } from "../domain/protocol";
import { Emoji } from "./Emoji";
import {
  greetings,
  replies,
  useRoundReplies,
  quickAnswer,
} from "./round-replies";
import styles from "./RoomReplies.module.css";

export function RoomReplies({
  desktop = false,
  snapshot,
  onText,
}: {
  desktop?: boolean;
  snapshot: Pick<Snapshot, "chat" | "chatSequence" | "finished" | "seats"> &
    Partial<Pick<Snapshot, "actor">>;
  onText: (text: string) => void;
}) {
  const { reply, cooling, send } = useRoundReplies(
    snapshot.chat,
    snapshot.chatSequence,
    onText,
    desktop,
  );
  const answer =
    desktop && quickAnswer(reply, snapshot.seats[snapshot.actor ?? -1]?.id);
  const avatar =
    (reply &&
      snapshot.seats.find((seat) => seat.id === reply.sender)?.avatar) ||
    "😊";
  return (
    <div
      className={styles.replies}
      data-desktop={desktop || undefined}
      data-cooling={cooling || undefined}
    >
      <div className={styles.chips} role="group" aria-label="发送到房间聊天">
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        >
          <path d="M6 3h8a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4H9l-5 3v-3.6A4 4 0 0 1 2 11V7a4 4 0 0 1 4-4Z" />
          <path d="M6 9h1m2.5 0h1M13 9h1" strokeLinecap="round" />
        </svg>
        {(snapshot.finished ? replies : greetings).map((text) => (
          <button
            key={text}
            type="button"
            title={`发送到房间聊天：${text}`}
            aria-disabled={cooling}
            onClick={() => send(text)}
          >
            {text}
          </button>
        ))}
      </div>
      <span className={styles.reply} role="status" aria-atomic="true">
        {reply && (
          <span key={reply.id} className={styles.replyBubble}>
            <span className={styles.replyAvatar} aria-hidden="true">
              <Emoji text={avatar} />
            </span>
            <b>{reply.name}</b>
            <span className={styles.replyText}>{reply.text}</span>
          </span>
        )}
      </span>
      {answer && (
        <button
          type="button"
          className={styles.answer}
          aria-disabled={cooling}
          title="回复到房间聊天"
          onClick={() => send(answer)}
        >
          {answer}
        </button>
      )}
    </div>
  );
}
