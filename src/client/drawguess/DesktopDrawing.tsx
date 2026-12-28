import { useEffect, useRef, useState } from "react";
import type { DrawView } from "../../domain/drawguess/types";
import { seatAvatar } from "../../domain/avatar";
import { Button, Panel } from "../ui/Controls";
import { FullscreenIcon, CheckIcon } from "../ui/icons";
import { Emoji } from "../Emoji";
import { FayuDrawing } from "../fayu/FayuDrawing";
import { FayuCanvas } from "../fayu/FayuCanvas";
import { useTurnClock } from "../use-turn-clock";
import type { DrawTableProps } from "./DrawGuessTable";
import "../fayu/fayu.css";
import "./desktop-drawing.css";

function GuessBar({ view, snapshot, act, pending }: DrawTableProps) {
  const [text, setText] = useState("");
  const [sent, setSent] = useState<{ word: string; attempt: number }>();
  const field = useRef<HTMLInputElement>(null);
  const composing = useRef(false);
  const attempts = view.guesses[snapshot.actor]?.attempts ?? 0;
  const remaining = 30 - attempts;
  const blocked = pending || !text.trim() || remaining <= 0;
  useEffect(() => {
    const active = document.activeElement;
    if (
      active === document.body ||
      (!active?.matches(
        "input,textarea,[contenteditable=true],[role=textbox]",
      ) &&
        !active?.closest("[role=dialog]"))
    )
      field.current?.focus({ preventScroll: true });
  }, []);
  return (
    <form
      className="sketch-guess"
      onSubmit={(event) => {
        event.preventDefault();
        if (blocked || composing.current) return;
        const word = text.trim();
        setSent({ word, attempt: attempts + 1 });
        act({ type: "draw-guess", round: view.round, text: word });
        setText("");
        field.current?.focus({ preventScroll: true });
      }}
    >
      <input
        ref={field}
        value={text}
        aria-label="输入猜词"
        placeholder="你猜是什么？"
        maxLength={40}
        autoComplete="off"
        onChange={(event) => setText(event.target.value)}
        disabled={remaining <= 0}
        onCompositionStart={() => {
          composing.current = true;
        }}
        onCompositionEnd={() => {
          composing.current = false;
        }}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            (event.nativeEvent.isComposing ||
              event.keyCode === 229 ||
              composing.current)
          )
            event.stopPropagation();
        }}
      />
      <Button type="submit" variant="primary" disabled={blocked}>
        提交
      </Button>
      <small role="status">
        {remaining <= 0 ? (
          "本轮猜词次数已用完"
        ) : (
          <>
            {sent && attempts === sent.attempt
              ? `「${sent.word}」还没猜中`
              : attempts
                ? "还没猜中"
                : ""}
            {remaining <= 5 && `　还可猜 ${remaining} 次`}
          </>
        )}
      </small>
    </form>
  );
}

export function DesktopDrawing(props: DrawTableProps) {
  const { view, snapshot, pending, act, replay } = props;
  const { actor, seats } = snapshot;
  const drawing = view.phase === "drawing",
    done = view.phase === "finished",
    artist = actor === view.artist;
  const ready = !replay && !snapshot.paused && !snapshot.finished && actor >= 0;
  const canDraw = drawing && artist && !replay;
  const name = (i: number) => seats[i]?.name || `玩家 ${i + 1}`;
  const [finishSlot, setFinishSlot] = useState<HTMLSpanElement | null>(null);
  const [toolSlot, setToolSlot] = useState<HTMLDivElement | null>(null);
  const [zoom, setZoom] = useState(false);
  useEffect(() => {
    setZoom(false);
  }, [view.round]);
  const time = useTurnClock(
    snapshot.turnDeadline,
    snapshot.serverTime,
    !!snapshot.paused,
  );
  // Keep only rounds actually revealed in this mounted game. Never read an unrevealed prompt.
  const [album, setAlbum] = useState<DrawView[]>([]);
  const [picked, pick] = useState<number>();
  useEffect(() => {
    if (replay || view.phase !== "reveal") return;
    setAlbum((old) =>
      old.some((item) => item.round === view.round) ? old : [...old, view],
    );
  }, [view, replay]);
  const art =
    done && !replay
      ? (album.find((item) => item.round === picked) ?? view)
      : view;
  const picture = (
    <FayuDrawing strokes={art.strokes} fills={art.fills} layers={art.layers} />
  );
  const best = Math.max(...view.scores);
  const solved = view.solved.includes(actor);
  const headline = drawing
    ? artist
      ? view.prompt
      : view.hint
    : done
      ? "最终比分"
      : "揭晓答案";
  const tally = `${view.solved.length} / ${view.players - 1} 猜中`;
  return (
    <section className="draw-studio" aria-label="你画我猜">
      <div className="sketch-main">
        <header className="sketch-heading">
          <div>
            <small>
              第 {art.round + 1} / {view.players} 轮
            </small>
            <b>
              {artist && drawing
                ? "你来画"
                : `${name(art.artist)}${drawing ? "在画" : "的画"}`}
            </b>
          </div>
          <h2 title={headline}>{headline}</h2>
          <div className="sketch-clock">
            {!replay && !done && time !== null && (
              <strong data-urgent={drawing && time <= 10}>{time} 秒</strong>
            )}
            {canDraw ? (
              <span ref={setFinishSlot} />
            ) : (
              <button
                type="button"
                title="放大画作"
                aria-label="放大画作"
                onClick={() => setZoom(true)}
              >
                <FullscreenIcon />
              </button>
            )}
          </div>
        </header>
        <div className="sketch-work">
          {canDraw ? (
            <FayuCanvas
              key={view.round}
              draftKey={`${snapshot.room}:${seats[actor]?.id ?? actor}`}
              draftGame={`${snapshot.playId ?? snapshot.room}:${view.round}`}
              history={view.history}
              strokes={view.strokes}
              fills={view.fills ?? []}
              layers={view.layers}
              enabled={ready}
              pending={pending}
              round={view.round}
              act={act}
              studioTools={toolSlot}
              finishSlot={finishSlot}
              finish={{
                action: { type: "draw-next", round: view.round },
                label: "揭晓答案",
                confirm: "现在就揭晓答案？本轮作画会提前结束。",
              }}
            />
          ) : (
            <>
              {picture}
              <div className="sketch-bottom">
                {drawing ? (
                  ready && !solved && !artist ? (
                    <GuessBar key={`${view.round}:${actor}`} {...props} />
                  ) : (
                    <strong role="status">
                      {solved
                        ? "猜中了，等其他玩家完成"
                        : snapshot.paused
                          ? "已暂停"
                          : tally}
                    </strong>
                  )
                ) : (
                  <div className="sketch-result" role="status">
                    <strong>{art.prompt}</strong>
                    <span>
                      {art.solved.length
                        ? art.solved.map(name).join("、") + " 猜中"
                        : "本轮无人猜中"}
                    </span>
                    {!done && ready && artist && (
                      <Button
                        variant="primary"
                        disabled={pending}
                        onClick={() =>
                          act({ type: "draw-next", round: view.round })
                        }
                      >
                        {view.round + 1 === view.players
                          ? "查看比分"
                          : "下一轮"}
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      <aside className="sketch-side">
        <div ref={setToolSlot} className="sketch-slot" />
        <div className="sketch-standings">
          <header>
            <b>{done ? "排名" : "积分"}</b>
            {!done && <small>{tally}</small>}
          </header>
          <ol aria-label="分数">
            {view.scores
              .map((score, i) => ({ score, i }))
              .sort((a, b) => (done ? b.score - a.score : 0))
              .map(({ score, i }) => {
                const order = view.solved.indexOf(i);
                return (
                  <li
                    key={i}
                    aria-current={actor === i}
                  >
                    <span className="sketch-avatar">
                      <Emoji text={seats[i] ? seatAvatar(seats[i]) : "😊"} />
                    </span>
                    <b title={name(i)}>{name(i)}</b>
                    {done ? (
                      score === best && <small>获胜</small>
                    ) : view.artist === i ? (
                      <small>
                        画手
                        {!drawing &&
                          view.solved.length > 0 &&
                          ` +${view.solved.length}`}
                      </small>
                    ) : (
                      order >= 0 && (
                        <small className="sketch-stamp">
                          <CheckIcon size={14} />
                          {order === 0 ? "首个猜中 +3" : "猜中 +2"}
                        </small>
                      )
                    )}
                    <strong>{score}</strong>
                  </li>
                );
              })}
          </ol>
          {done && !replay && album.length > 1 && (
            <nav aria-label="本局画册">
              <b>本局画册</b>
              {album.map((item) => (
                <button
                  key={item.round}
                  aria-pressed={item.round === art.round}
                  onClick={() => pick(item.round)}
                >
                  <FayuDrawing
                    strokes={item.strokes}
                    fills={item.fills}
                    layers={item.layers}
                  />
                  <span>
                    {item.prompt}
                    <small>{name(item.artist)}</small>
                  </span>
                </button>
              ))}
            </nav>
          )}
        </div>
      </aside>
      <Panel
        title={drawing ? "画作" : (art.prompt ?? "画作")}
        className="ui-panel-wide sketch-zoom"
        open={!canDraw && zoom}
        onOpenChange={setZoom}
      >
        {picture}
      </Panel>
    </section>
  );
}
