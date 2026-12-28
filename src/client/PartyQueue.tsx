import styles from "./PartyQueue.module.css";
import { llmUiEnabled } from "./llm-ui";
import { mahjongModeNames } from "../domain/mahjong/types";
import type { Command, Snapshot } from "../domain/protocol";
import { gameCatalogue } from "../domain/catalogue";
import { RoomSetup } from "./RoomSetup";
import { Button } from "./ui/Controls";
import { useEffect, useLayoutEffect, useRef } from "react";
import { usePresentation } from "./motion";
export type QueueCommand =
  | Omit<Extract<Command, { type: "queue-set" }>, "token">
  | Omit<Extract<Command, { type: "queue-apply" }>, "token">;
const useSafeLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;
export function PartyQueue({
  snapshot,
  send,
  onError,
  compact = false,
  nestedDialogs = false,
}: {
  compact?: boolean;
  nestedDialogs?: boolean;
  snapshot: Snapshot;
  send: (command: QueueCommand) => void;
  onError: (message: string) => void;
}) {
  const queue = snapshot.partyQueue ?? { revision: 0, entries: [] };
  const { ui: motion } = usePresentation();
  const list = useRef<HTMLOListElement>(null);
  const positions = useRef(new Map<string, number>());
  const signature = `${compact ? "compact" : "full"}:${queue.entries
    .map((entry) => entry.id)
    .join("|")}`;
  useSafeLayoutEffect(() => {
    const element = list.current;
    if (!element || typeof window === "undefined") return;
    const next = new Map<string, number>(),
      animate =
        motion &&
        (typeof matchMedia === "undefined" ||
          !matchMedia("(prefers-reduced-motion: reduce)").matches);
    for (const item of element.querySelectorAll<HTMLLIElement>(
      ":scope > li[data-queue-id]",
    )) {
      const id = item.dataset.queueId;
      if (!id) continue;
      const top = item.getBoundingClientRect().top;
      next.set(id, top);
      const previous = positions.current.get(id);
      if (animate && previous !== undefined && Math.abs(previous - top) > 1)
        item.animate(
          [
            { transform: `translateY(${previous - top}px)` },
            { transform: "translateY(0)" },
          ],
          { duration: 260, easing: "cubic-bezier(0.2, 0.8, 0.25, 1)" },
        );
    }
    positions.current = next;
  }, [signature, motion]);
  return (
    <section
      className={styles.queue}
      aria-label="连续聚会队列"
      data-compact={compact || undefined}
      data-motion-scope="ui"
    >
      <h3>{compact ? "已安排" : "接下来玩"}</h3>
      {!queue.entries.length && <p className="muted">尚未安排下一局</p>}
      <ol ref={list}>
        {(compact ? queue.entries.slice(0, 1) : queue.entries).map(
          (item, index) => (
            <li key={item.id} data-queue-id={item.id}>
              <strong>
                {gameCatalogue[item.config.kind].name}
                {item.config.kind === "scmj"
                  ? `（${mahjongModeNames[item.config.mahjong.mode ?? "sichuan"]}）`
                  : ""}
              </strong>
              <span>
                　{item.config.humans} 真人，{item.config.ai.length} AI
              </span>
              {snapshot.canManage && (
                <div className={styles.actions}>
                  {!compact && (
                    <Button
                      disabled={index === 0}
                      onClick={() => {
                        const entries = [...queue.entries];
                        [entries[index - 1], entries[index]] = [
                          entries[index],
                          entries[index - 1],
                        ];
                        send({
                          type: "queue-set",
                          revision: queue.revision,
                          entries,
                        });
                      }}
                    >
                      上移
                    </Button>
                  )}
                  {!compact && (
                    <Button
                      onClick={() =>
                        send({
                          type: "queue-set",
                          revision: queue.revision,
                          entries: queue.entries.filter(
                            (entry) => entry.id !== item.id,
                          ),
                        })
                      }
                    >
                      移除
                    </Button>
                  )}
                  {index === 0 && !snapshot.playing && (
                    <RoomSetup
                      key={item.id}
                      snapshot={snapshot}
                      showLlm={llmUiEnabled}
                      proposedConfig={item.config}
                      onError={onError}
                      overlayClassName={
                        nestedDialogs ? "nested-dialog-overlay" : undefined
                      }
                      onApply={(setup) =>
                        send({
                          type: "queue-apply",
                          id: item.id,
                          revision: queue.revision,
                          setup,
                        })
                      }
                    />
                  )}
                </div>
              )}
            </li>
          ),
        )}
      </ol>
      {!compact && snapshot.canManage && queue.entries.length < 12 && (
        <RoomSetup
          snapshot={snapshot}
          purpose="enqueue"
          showLlm={llmUiEnabled}
          onError={onError}
          overlayClassName={nestedDialogs ? "nested-dialog-overlay" : undefined}
          onApply={(setup) =>
            send({
              type: "queue-set",
              revision: queue.revision,
              entries: [
                ...queue.entries,
                { id: crypto.randomUUID(), config: setup.config },
              ],
            })
          }
        />
      )}
    </section>
  );
}
