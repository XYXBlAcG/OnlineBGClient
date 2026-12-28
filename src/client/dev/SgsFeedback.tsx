import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { GameSnapshot } from "../OriginalGame";
import { heroName } from "../../domain/terms";
import { UpstreamRuntime } from "../../upstream/runtime";
import { healthChanges } from "./sgs-health";
import { CutIn, SeatState, SgsResult, type Moment } from "./SgsMoments";
import { identity, publicSkills, revealedSeats } from "./sgs-moments";
import { SgsPlays } from "./SgsPlays";
import styles from "./SgsTable.module.css";

const runtime = new UpstreamRuntime();
const { qy: phase, PR: stage, Sp, D7 } = runtime.load(8655);
const rules = runtime.load(5051);

const turnLabels = new Map<number, string>([
  [phase.RESPOND_TO_SHA, "dodge"],
  [phase.RESPOND_TO_JIN_NANG, "counter"],
  [phase.RESPOND_TO_WU_XIE, "counter"],
  [phase.PLAY_CARD, "play"],
  [phase.DISCARD_CARD, "discard"],
]);

type Notice = { seat: number; text: string; delta?: number; version: number };

export function SgsFeedback({
  snapshot,
  onReset,
  actions,
  readOnly,
  playback,
  active,
  rate,
}: {
  onReset?: () => void;
  actions?: React.ReactNode;
  readOnly: boolean;
  playback: boolean;
  active: boolean;
  rate: number;
  snapshot: GameSnapshot;
}) {
  const view = snapshot.state?.kind === "sgs" ? snapshot.state.view : undefined;
  const previous = useRef(snapshot);
  const feedback = useRef<HTMLDivElement>(null);
  const [health, setHealth] = useState<Notice[]>([]);
  const [history, setHistory] = useState<Element | null>(null);
  const [signal, setSignal] = useState<Moment>();
  const [anchors, setAnchors] = useState<Element[]>([]);
  const [row, setRow] = useState<Element | null>(null);
  const pass =
    snapshot.candidates?.length === 1 && snapshot.candidates[0].action;
  const onlyPass =
    pass &&
    pass.type === "sgs-choice" &&
    pass.button === 1 &&
    pass.skill === -1 &&
    !pass.cards.length;
  const speed = Math.max(0.25, Math.min(rate, 4));
  const count = view?.hero.length ?? 0;
  const mode =
    count === 2
      ? "双人对决"
      : view && rules.bg(view.rule, count)[Sp.MODE] === D7.TEAM_MODE
        ? "组队模式"
        : "身份模式";

  // Locate the existing controls after the upstream renderer commits. Never
  // replace a playable node or infer hidden identities from the full room.
  useLayoutEffect(() => {
    const area = feedback.current?.parentElement;
    const priorFrame = previous.current;
    previous.current = snapshot;
    const last =
      priorFrame.state?.kind === "sgs" ? priorFrame.state.view : undefined;
    if (!area || !view) return;
    setHistory(area.querySelector(".sgs-play-history"));
    setRow(
      view.stage === stage.FINISH
        ? area.querySelector(".sgs-hand-panel > .flex-grow > .h-10")
        : null,
    );
    const seats = Array.from(
      area.querySelectorAll(".sgs-public-panel .hero-surface"),
    );
    setAnchors((old) =>
      old.length === seats.length && old.every((el, i) => el === seats[i])
        ? old
        : seats,
    );
    if (
      !active ||
      (snapshot.version !== priorFrame.version &&
        snapshot.version !== priorFrame.version + 1)
    ) {
      setHealth((old) => (old.length ? [] : old));
      setSignal(undefined);
      return;
    }
    if (
      snapshot.version === priorFrame.version ||
      !last ||
      last.stage !== stage.PLAY
    )
      return;
    const revealed = revealedSeats(last, view)[0];
    if (revealed !== undefined) {
      setSignal({
        kind: "reveal",
        seat: revealed,
        text: identity(view.roles[revealed])!,
        version: snapshot.version,
      });
    } else if (view.stage === stage.PLAY) {
      const prior = publicSkills(last);
      for (const [seat, text] of publicSkills(view)) {
        if (prior.get(seat) === text) continue;
        setSignal({ kind: "skill", seat, text, version: snapshot.version });
        break;
      }
    }
    const changes = healthChanges(last.playerBlood, view.playerBlood)
      .filter(
        ({ seat }) => last.hero[seat] && last.hero[seat] === view.hero[seat],
      )
      .map(({ seat, delta }) => ({
        seat,
        delta,
        text: (delta > 0 ? "+" : "") + delta,
        version: snapshot.version,
      }));
    if (changes.length) setHealth(changes);
  }, [active, view, snapshot]);

  useEffect(() => {
    if (!health.length) return;
    const clear = setTimeout(() => setHealth([]), 1600 / speed);
    return () => clearTimeout(clear);
  }, [health, speed]);

  useEffect(() => {
    if (!signal) return;
    const clear = setTimeout(
      () => setSignal(undefined),
      (signal.kind === "skill" ? 1650 : 2100) / speed,
    );
    return () => clearTimeout(clear);
  }, [signal, speed]);
  const moment = signal;
  const notices: Notice[] =
    moment?.kind === "skill" ? [...health, moment] : health;
  return (
    <div ref={feedback} className={styles.feedback}>
      {view && view.stage === stage.FINISH && (
        <SgsResult
          row={row}
          view={view}
          actor={snapshot.actor}
          onReset={onReset}
          readOnly={readOnly}
          actions={actions}
          autoOpen={!playback}
          animate={active}
          names={snapshot.seats.map((s) => s.name)}
        />
      )}
      {view && moment && history && view.stage === stage.PLAY && (
        <CutIn view={view} history={history} moment={moment} />
      )}
      {view &&
        view.hero.map((id, seat) => {
          const anchor = anchors.find(
            (el) => el.getAttribute("data-guide-id") === String(id),
          );
          return anchor
            ? createPortal(
                <SeatState
                  view={view}
                  seat={seat}
                  revealed={signal?.kind === "reveal" && signal.seat === seat}
                />,
                anchor,
                "state-" + seat,
              )
            : null;
        })}
      {view && history && (
        <SgsPlays
          actor={snapshot.actor}
          version={snapshot.version}
          root={feedback}
          onlyPass={!!onlyPass}
          active={active}
          rate={speed}
          modeLabel={mode}
          skill={publicSkills(view).get(snapshot.actor)}
          view={view}
          response={turnLabels.get(view.dcdType) ?? "respond"}
        />
      )}
      {view &&
        notices.map(({ seat, text, delta, version }) => {
          const anchor = anchors.find(
            (el) =>
              el.getAttribute("data-guide-id") === String(view.hero[seat]),
          );
          if (!anchor) return null;
          const type =
            delta === undefined ? "skill" : delta > 0 ? "heal" : "loss";
          return createPortal(
            <span
              role="status"
              className={styles.notice}
              data-effect={type}
              aria-label={
                heroName(view.hero[seat]) +
                (delta === undefined ? "发动" : "体力") +
                text
              }
            >
              {text}
            </span>,
            anchor,
            [seat, type, version].join("-"),
          );
        })}
    </div>
  );
}
