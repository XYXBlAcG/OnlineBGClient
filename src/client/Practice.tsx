import type { PracticeWorkerResponse } from "./practice-worker";
import styles from "./mahjong/PracticeLesson.module.css";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { cuePlayer } from "./sound";
import { gameCatalogue } from "../domain/catalogue";
import {
  initialMahjongLesson,
  advanceMahjongLesson,
  mahjongLesson,
} from "./mahjong/practice-lesson";
import type { RoomConfig, Snapshot } from "../domain/protocol";
import type { Action } from "../domain/types";
import { OriginalGameLazy } from "./OriginalGameLazy";
import { BeginnerGuide } from "./BeginnerGuide";
import { Button } from "./ui/Controls";
import { createPracticeSession } from "./practice-room";

// The quick mute belongs to the practice session, including restarts.
// It must not modify the user's global sound preference.
export function usePracticeSound(enabled: boolean, volume: number) {
  const [override, setOverride] = useState<boolean>();
  const active = override ?? enabled;
  return { active, volume, toggle: () => setOverride(!active) };
}

export function PracticeSession({
  source,
  onReset,
  onClose,
  initialSession,
  animationActive,
  audio,
  tools,
  legacyBattle,
}: {
  source: RoomConfig;
  onReset: () => void;
  onClose: () => void;
  tools?: ReactNode;
  legacyBattle?: boolean;
  animationActive?: boolean;
  audio?: ReturnType<typeof usePracticeSound>;
  initialSession?: ReturnType<typeof createPracticeSession>;
}) {
  const session = useMemo(
    () => initialSession ?? createPracticeSession(source),
    [initialSession, source],
  );
  const [lessonProgress, setLessonProgress] = useState(initialMahjongLesson);
  const [snapshot, setSnapshot] = useState<Snapshot>(() =>
    session.room.snapshot(session.token),
  );
  const [error, setError] = useState("");
  const [guideOpen, setGuideOpen] = useState(!initialSession);
  const [mahjongTools, setMahjongTools] = useState<HTMLSpanElement | null>(
    null,
  );
  const [guideSlot, setGuideSlot] = useState<HTMLDivElement | null>(null);
  const game = gameCatalogue[source.kind];
  useEffect(() => {
    const worker = new Worker(
      new URL("./practice-worker.ts", import.meta.url),
      { type: "module" },
    );
    let busy = false,
      disposed = false,
      workerFailed = false,
      failedVersion = -1;
    worker.onmessage = (event: MessageEvent<PracticeWorkerResponse>) => {
      if (disposed) return;
      busy = false;
      if (event.data.version !== session.room.version) return;
      if ("error" in event.data) {
        failedVersion = event.data.version;
        setError(event.data.error);
        return;
      }
      try {
        if (
          session.room.queueDecision(event.data.result, event.data.version) &&
          session.room.commitIfDue()
        )
          setSnapshot(session.room.snapshot(session.token));
      } catch (error) {
        failedVersion = event.data.version;
        setError(String(error));
      }
    };
    worker.onerror = (event) => {
      if (disposed) return;
      workerFailed = true;
      busy = false;
      setError(event.message);
    };
    const timer = setInterval(() => {
      try {
        const committed = session.room.commitIfDue();
        if (session.room.resolveIfDue() || committed)
          setSnapshot(session.room.snapshot(session.token));
      } catch (error) {
        failedVersion = session.room.version;
        setError(String(error));
      }
      if (
        busy ||
        workerFailed ||
        failedVersion === session.room.version ||
        session.room.hasEnded
      )
        return;
      const request = session.room.aiRequest();
      if (!request) return;
      busy = true;
      worker.postMessage({ request, version: session.room.version });
    }, 450);
    return () => {
      disposed = true;
      clearInterval(timer);
      worker.terminate();
    };
  }, [session]);
  const lesson = mahjongLesson(snapshot, lessonProgress);
  const act = (action: Action) => {
    try {
      session.room.act(
        session.token,
        `practice:${Date.now()}`,
        session.room.version,
        action,
      );
      setSnapshot(session.room.snapshot(session.token));
      setLessonProgress((progress) => advanceMahjongLesson(progress, action));
      setError("");
    } catch (value) {
      setError(value instanceof Error ? value.message : String(value));
    }
  };
  const unlock = audio
    ? () => {
        void cuePlayer.unlock().catch(() => {});
      }
    : undefined;
  return (
    <main
      className="practice-shell"
      data-mahjong-practice={source.kind === "scmj" ? "" : undefined}
      data-uno-practice={source.kind === "uno" ? "" : undefined}
      onPointerDownCapture={unlock}
      onKeyDownCapture={unlock}
    >
      <header className="practice-heading">
        <div>
          <strong>练习 · {game.name}</strong>
          <small>教学 AI · 不会发送到真实房间</small>
        </div>
        {error && <span role="status">{error}</span>}
        <div className="practice-actions">
          {tools}
          {audio && (
            <Button
              aria-pressed={audio.active}
              aria-label="牌桌音效"
              title={audio.active ? "关闭牌桌音效" : "开启牌桌音效"}
              className={styles.speaker}
              onClick={audio.toggle}
            >
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 9h4l5-4v14l-5-4H3Z" />
                <path
                  d={
                    audio.active
                      ? "M16 9a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12"
                      : "m16 10 5 5m0-5-5 5"
                  }
                />
              </svg>
            </Button>
          )}
          {source.kind === "scmj" && (
            <span ref={setMahjongTools} className="scmj-toolbar-tools" />
          )}
          <Button
            aria-pressed={guideOpen}
            onClick={() => setGuideOpen((value) => !value)}
          >
            {guideOpen ? "隐藏引导" : "显示引导"}
          </Button>
          <Button onClick={onReset}>重新开始</Button>
          <Button onClick={onClose}>退出练习</Button>
        </div>
      </header>
      <div className="practice-layout" data-guide-open={guideOpen}>
        <section
          className={`game-area practice-game-area ${styles.table}`}
          data-lesson={
            source.kind === "scmj" && guideOpen && !lesson?.complete
              ? snapshot.state?.kind === "scmj" &&
                snapshot.state.view.phase === "lack"
                ? "lack"
                : snapshot.state?.kind === "scmj" &&
                    snapshot.state.view.phase === "response"
                  ? "response"
                  : "hand"
              : undefined
          }
        >
          {lesson && guideOpen && (
            <section className={styles.task} aria-label="麻将实操任务">
              <ol>
                {lesson.steps.map((title, index) => (
                  <li
                    key={title}
                    aria-current={index === lesson.stage ? "step" : undefined}
                  >
                    {title}
                  </li>
                ))}
              </ol>
              <strong role="status">{lesson.title}</strong>
              <p>{lesson.hint}</p>
              <span>已完成 {Math.min(3, lesson.discards)} / 3 次出牌</span>
              {lesson.complete && (
                <Button onClick={() => setGuideOpen(false)}>
                  继续自由练习
                </Button>
              )}
            </section>
          )}

          <OriginalGameLazy
            legacyBattle={legacyBattle}
            practiceReset={onReset}
            mahjongTools={mahjongTools}
            tableSound={audio?.active}
            soundVolume={audio?.volume}
            animationActive={animationActive}
            snapshot={snapshot}
            act={act}
            end={onClose}
            replay={false}
          />
          <BeginnerGuide
            kind={source.kind}
            snapshot={snapshot}
            dock={guideSlot}
            enabled={guideOpen}
            visible={guideOpen}
            onChange={setGuideOpen}
            showToggle={false}
            showLocator={false}
          />
        </section>
        <aside className="room-sidebar practice-sidebar" hidden={!guideOpen}>
          <div
            ref={setGuideSlot}
            className="room-guide-slot"
            hidden={!guideOpen}
          />
        </aside>
      </div>
    </main>
  );
}

export function Practice({
  tableSound = true,
  soundVolume = 0.5,
  source,
  onClose,
}: {
  source: RoomConfig;
  onClose: () => void;
  tableSound?: boolean;
  soundVolume?: number;
}) {
  const audio = usePracticeSound(tableSound, soundVolume);
  const [reset, setReset] = useState(0);
  return (
    <PracticeSession
      key={reset}
      audio={
        ["scmj", "uno", "sgs", "miner"].includes(source.kind) ? audio : undefined
      }
      source={source}
      onReset={() => setReset((value) => value + 1)}
      onClose={onClose}
    />
  );
}
