import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { SgsView } from "../../domain/types";
import { heroName } from "../../domain/terms";
import { useMotion } from "../use-motion";
import { identity, outcome } from "./sgs-moments";
import { lines } from "./sgs-narration";
import styles from "./SgsMoments.module.css";

export type Moment = {
  seat: number;
  text: string;
  version: number;
  kind: "skill" | "reveal";
};

export function CutIn({
  moment,
  view,
  history,
}: {
  moment: Moment;
  view: SgsView;
  history: Element;
}) {
  const id = view.hero[moment.seat];
  return createPortal(
    <div className={styles.cut} data-moment={moment.kind} aria-hidden="true">
      <span
        className={styles.portrait}
        data-sgs-portrait=""
        data-guide-id={id}
      />
      <div>
        <span>
          {heroName(id)}
          {moment.kind === "reveal" ? " 出局" : ""}
        </span>
        <strong>{moment.text}</strong>
        {moment.kind === "skill" && lines[moment.text] && (
          <small>{lines[moment.text]}</small>
        )}
      </div>
    </div>,
    history,
    [moment.version, moment.seat, moment.kind].join("-"),
  );
}

export function SeatState({
  view,
  seat,
  revealed,
}: {
  view: SgsView;
  seat: number;
  revealed: boolean;
}) {
  const alive = view.alivePlayerIds.includes(seat);
  if (alive && view.playerBlood[seat] > 0) return null;
  const role = identity(view.roles[seat]);
  return (
    <span
      className={styles.seal}
      role="status"
      aria-label={
        heroName(view.hero[seat]) + (alive ? "濒死" : "出局" + (role ?? ""))
      }
      data-state={alive ? "dying" : "out"}
      data-reveal={revealed}
    >
      {alive ? "濒死" : (role ?? "出局")}
    </span>
  );
}

export function SgsResult({
  view,
  actor,
  row,
  onReset,
  actions,
  readOnly = false,
  autoOpen = true,
  animate = true,
  names,
}: {
  view: SgsView;
  actor: number;
  row: Element | null;
  // Practice provides a local restart. Rooms pass their own continuation
  // UI through actions, while spectators and replays are read-only.
  onReset?: () => void;
  actions?: ReactNode;
  readOnly?: boolean;
  autoOpen?: boolean;
  animate?: boolean;
  names?: string[];
}) {
  const result = outcome(view, actor);
  const [open, setOpen] = useState(autoOpen);
  const ref = useRef<HTMLDialogElement>(null);
  const motion = useMotion(animate, false);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !open) return;
    const timer = window.setTimeout(
      () => {
        if (!dialog.open) dialog.showModal();
        dialog.querySelector("h2")?.focus();
      },
      motion ? 500 : 0,
    );
    return () => {
      window.clearTimeout(timer);
      dialog.close();
    };
  }, [motion, open]);
  if (!result) return null;
  if (!open) {
    const action = (
      <button
        data-open-result=""
        className={"inline-block " + styles.reopen}
        onClick={() => setOpen(true)}
      >
        查看结算
      </button>
    );
    // Keep the reopen entry even when there is no roster row to host it.
    return row ? createPortal(action, row) : action;
  }
  return (
    <dialog
      className={styles.result}
      ref={ref}
      onCancel={() => setOpen(false)}
      data-animate={motion}
      aria-labelledby="sgs-result"
      data-won={result.won}
      data-readonly={readOnly || undefined}
    >
      <header>
        <h2 tabIndex={-1} id="sgs-result">
          {result.title}
        </h2>
        <p>{result.summary}</p>
      </header>
      <ol className={styles.roster}>
        {result.rows.map(({ seat, name, id, role, won, alive }) => (
          <li
            key={seat}
            data-winner={won}
            data-alive={alive}
            data-sgs-portrait=""
            data-guide-id={id}
          >
            <div className={styles.face} />
            <span className={styles.role}>{role}</span>
            <strong title={names?.[seat] || name}>
              {name}
              {seat === actor && <small>你</small>}
            </strong>
            {names?.[seat] && (
              <span className={styles.nickname}>{names[seat]}</span>
            )}
            <span className={styles.status}>{alive ? "存活" : "出局"}</span>
            {won && <span className={styles.win}>胜</span>}
          </li>
        ))}
      </ol>
      <footer>
        <button onClick={() => setOpen(false)}>查看牌桌</button>
        {!readOnly && onReset && <button onClick={onReset}>再来一局</button>}
        {!readOnly && actions}
      </footer>
    </dialog>
  );
}
