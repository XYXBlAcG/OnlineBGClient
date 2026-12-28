import { useState } from "react";
import type { Action } from "../../domain/types";
import { OriginalGameLazy } from "../OriginalGameLazy";
import { Confirmation } from "../Confirmation";
import { useMotion } from "../use-motion";
import { useMobile } from "../use-mobile";
import { useMobileViewport } from "../use-mobile-viewport";
import { PracticeSession } from "../Practice";
import { createDraftRoom } from "./sgs-draft-room";
import { HeroDraft } from "../sgs/HeroDraft";
import { Button } from "../ui/Controls";
import theme from "./SgsTheme.module.css";
import table from "./SgsTable.module.css";
import styles from "./SgsDraft.module.css";

type Seats = 2 | 5;
function Draft({
  count,
  changeSeats,
  onReset,
}: {
  count: Seats;
  changeSeats: (count: Seats) => void;
  onReset: () => void;
}) {
  const mobile = useMobile();
  const motion = useMotion(true);
  useMobileViewport(mobile);
  const shell = mobile ? "app-shell mobile-shell" : "app-shell";
  const [session] = useState(() => createDraftRoom(count));
  const [original, setOriginal] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const back = () => window.location.assign(window.location.pathname);
  const submit = (action: Action) => {
    try {
      session.choose(action);
      setPlaying(true);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    }
  };
  if (playing) {
    return (
      <div
        data-seats={count}
        className={`${shell} ${styles.practice} ${original ? "" : theme.type + " " + table.ink}`}
      >
        <Confirmation />
        <PracticeSession
          animationActive={motion}
          initialSession={session}
          tools={
            <Button onClick={() => setOriginal(!original)}>
              {original ? "新版牌桌" : "原版牌桌"}
            </Button>
          }
          legacyBattle={original}
          source={session.config}
          onReset={onReset}
          onClose={back}
        />
      </div>
    );
  }
  return (
    <main data-seats={count} className={`${styles.stage} ${theme.type}`}>
      <header className={styles.bar}>
        <button onClick={back}>
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            aria-hidden="true"
          >
            <path d="m15 5-7 7 7 7" />
          </svg>
          返回大厅
        </button>
        <div role="group" aria-label="练习人数" className={styles.modes}>
          {([2, 5] as const).map((n) => (
            <button
              key={n}
              aria-pressed={n === count}
              onClick={() => changeSeats(n)}
            >
              {n === 2 ? "双人" : "五人身份"}
            </button>
          ))}
        </div>
        <button onClick={() => setOriginal(!original)}>
          {original ? "新版选将" : "原版选将"}
        </button>
      </header>
      {error && <div role="alert">{error}</div>}
      {original ? (
        <div className={`${shell} game-area ${styles.old}`}>
          <Confirmation />
          <OriginalGameLazy
            snapshot={session.snapshot}
            act={submit}
            end={back}
            legacyDraft
          />
        </div>
      ) : (
        <HeroDraft
          snapshot={session.snapshot}
          act={submit}
          interactive
          pending={playing}
          preview
        />
      )}
    </main>
  );
}

export default function SgsDraft() {
  const [run, setRun] = useState(0);
  const [count, setCount] = useState<Seats>(() =>
    new URLSearchParams(window.location.search).get("seats") === "5" ? 5 : 2,
  );
  const changeSeats = (next: Seats) => {
    if (count === next) return;
    const url = new URL(window.location.href);
    if (next === 5) url.searchParams.set("seats", "5");
    else url.searchParams.delete("seats");
    window.history.replaceState(window.history.state, "", url);
    setCount(next);
  };
  return (
    <Draft
      key={count + "-" + run}
      count={count}
      changeSeats={changeSeats}
      onReset={() => setRun(run + 1)}
    />
  );
}
