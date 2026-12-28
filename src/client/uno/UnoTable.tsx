import { useState, useLayoutEffect, useRef, type CSSProperties } from "react";
import { unoCardFace } from "../../domain/uno-cards";
import type { Action, UnoView } from "../../domain/types";
import { AvatarSurface, type AvatarSurfaceProps } from "../AvatarSurface";
import type { GameSnapshot } from "../OriginalGame";
import { Button, Panel } from "../ui/Controls";
import { UnoTeamPanel } from "./UnoTeamPanel";
import { handHighlights, seatOrder, tableUpdate } from "./uno-feedback";
import "./uno-table.css";

const colors = ["红色", "黄色", "绿色", "蓝色", "任意颜色"];
const marks = ["●", "■", "▲", "◆"];
const cardSymbols = [
  "0",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "⋆",
  "⊘",
  "",
  "+2",
  "✦",
  "+4",
];
const specialNames = ["任意数", "跳过", "换向", "+2", "万能牌", "万能 +4"];
type Play = Extract<Action, { type: "uno-play" }>;

function cardName(card: number): string {
  const face = unoCardFace(card);
  if (!face) return "牌背";
  const name = specialNames[face.type - 10] ?? String(face.type);
  return face.color === 4 ? name : colors[face.color] + " " + name;
}

function Direction({ clockwise }: { clockwise: boolean }) {
  return (
    <svg
      className="uno-orbit"
      data-reverse={!clockwise || undefined}
      viewBox="0 0 540 242"
      aria-hidden="true"
    >
      <g transform={clockwise ? undefined : "translate(540 0) scale(-1 1)"}>
        <path
          d="M115 33C8 62 -22 154 89 200 M425 209C532 180 562 88 451 42"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          opacity=".33"
        />
        <path
          d="M44 169Q-8 82 98 47L93 37 135 38 102 61 103 52Q14 84 44 169 M496 73Q548 160 442 195L447 205 405 204 438 181 437 190Q526 158 496 73"
          fill="currentColor"
        />
      </g>
    </svg>
  );
}

function UnoCard({
  card,
  selected,
  disabled,
  muted,
  onSelect,
  under,
  fan = 0,
  fresh,
}: {
  card: number;
  selected?: boolean;
  disabled?: boolean;
  muted?: boolean;
  onSelect?: () => void;
  under?: boolean;
  fan?: number;
  fresh?: boolean;
}) {
  const face = unoCardFace(card);
  if (!face)
    return <span className="uno-card-back" role="img" aria-label="牌背" />;
  const symbol = cardSymbols[face.type];
  const mark =
    face.type === 12 ? (
      <svg className="uno-reverse-mark" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M4 10a8 8 0 0 1 13.6-3.7L20 9m0-5v5h-5M20 14a8 8 0 0 1-13.6 3.7L4 15m0 5v-5h5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ) : (
      symbol
    );
  const attributes = {
    className: "uno-print",
    "data-suit": face.color,
    "data-motion-key": under ? undefined : "uno-card-" + card,
    "aria-label": cardName(card),
  };
  const artwork = (
    <span className="uno-ink" aria-hidden="true">
      <span className="uno-index">{mark}</span>
      <span className="uno-value" data-compact={symbol.length > 1 || undefined}>
        {mark}
      </span>
      <span className="uno-index">{mark}</span>
    </span>
  );
  return onSelect ? (
    <button
      {...attributes}
      type="button"
      data-control="custom"
      data-guide-target="uno.hand"
      aria-pressed={selected}
      aria-label={cardName(card) + (fresh ? "，刚摸到" : "")}
      data-fresh={fresh || undefined}
      style={
        {
          "--tilt": fan * 5 + "deg",
          "--lift": fan * fan * 11 + "px",
        } as CSSProperties
      }
      data-muted={muted || undefined}
      disabled={disabled}
      onClick={onSelect}
    >
      {artwork}
      {fresh && (
        <span className="uno-new" aria-hidden="true">
          新
        </span>
      )}
    </button>
  ) : (
    <span {...attributes} role="img">
      {artwork}
    </span>
  );
}

export function UnoTable({
  avatar,
  snapshot,
  view,
  act,
  interactive,
  pending,
}: {
  avatar: Omit<AvatarSurfaceProps, "index">;
  snapshot: GameSnapshot;
  view: UnoView;
  act: (action: Action) => void;
  interactive: boolean;
  pending: boolean;
}) {
  const { actor, seats, finished, paused } = snapshot;
  const [selection, setSelection] = useState<{
    card: number | null;
    version: number;
  }>();
  const [choice, setChoice] = useState<{ card: number; version: number }>();
  const [call, setCall] = useState<number>();
  const actions = (snapshot.candidates ?? []).map(({ action }) => action);
  const plays = actions.filter(
    (action): action is Play => action.type === "uno-play",
  );
  const hand = view.playerCards[actor] ?? [];
  const order = seatOrder(seats.length, actor);
  const previous = useRef<{
    view: UnoView;
    version: number;
    actor: number;
  }>();
  const [recent, setRecent] = useState<number[]>([]);
  const [beneath, setBeneath] = useState<number>();
  const [event, setEvent] = useState("");
  const scroll = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const before = previous.current;
    if (before?.version === snapshot.version && before.actor === actor) return;
    previous.current = { view, version: snapshot.version, actor };
    const last =
      before &&
      before.actor === actor &&
      before.version + 1 === snapshot.version
        ? before.view
        : undefined;
    setEvent(
      tableUpdate(
        view,
        last,
        seats.map((s) => s.name),
        actor,
      ),
    );
    const highlights = handHighlights({
      previous: before,
      view,
      version: snapshot.version,
      actor,
      replay: avatar.replay,
      finished,
    });
    setBeneath(highlights.beneath);
    if (!highlights.recent) return;
    setRecent(highlights.recent);
    if (!highlights.recent.length) return;
    const extra = highlights.recent;
    const row = scroll.current;
    const node = row?.querySelector<HTMLElement>(
      '[data-motion-key="uno-card-' + extra[0] + '"]',
    );
    if (row && node) {
      const area = row.getBoundingClientRect(),
        box = node.getBoundingClientRect();
      if (box.left < area.left || box.right > area.right)
        row.scrollLeft += box.left - area.left - (area.width - box.width) / 2;
    }
  }, [view, snapshot.version, actor, hand, seats, finished, avatar.replay]);
  const selected =
    selection?.version === snapshot.version
      ? selection.card
      : view.isDrawThink &&
          view.waitFor === actor &&
          plays.some((action) => action.card === view.lastOpInfo.opCard)
        ? view.lastOpInfo.opCard
        : null;
  const selectedPlays = plays.filter(
    (candidate) => candidate.card === selected,
  );
  const wantsUno = call === snapshot.version;
  const playOptions = selectedPlays.filter(
    (action) => action.saidUno === wantsUno,
  );
  const start = actions.find((action) => action.type === "uno-start");
  const draw = actions.find((action) => action.type === "uno-draw");
  const report = actions.find((action) => action.type === "uno-report");
  const drawLabel =
    view.isDrawThink || (view.isLeadCard && view.currentNumber === 11)
      ? "不出"
      : view.currentPlus
        ? "摸 " + view.currentPlus + " 张"
        : "摸牌";
  const canCall = plays.some((action) => action.saidUno);
  const showChoice =
    interactive &&
    choice?.card === selected &&
    choice?.version === snapshot.version &&
    playOptions.length > 1;
  const turn = finished
    ? "本局结束"
    : paused
      ? "对局已暂停"
      : pending
        ? "等待确认…"
        : !view.isStart
          ? "等待先手"
          : view.waitFor === actor
            ? "轮到你了"
            : (seats[view.waitFor]?.name ?? "玩家") + "的回合";

  const canDraw =
    interactive &&
    !!draw &&
    !view.isDrawThink &&
    !(view.isLeadCard && view.currentNumber === 11);
  const drawOrPass = () => {
    if (draw) submit(draw);
  };
  const jump = plays.some((p) => p.jump);
  const actionHint =
    selected !== null
      ? cardName(selected)
      : !interactive || !view.isStart
        ? ""
        : jump
          ? "可以抢出相同牌"
          : view.isDrawThink
            ? "可打出刚摸到的牌或跳过"
            : view.currentPlus
              ? plays.length
                ? "可叠加或摸牌"
                : "需摸 " + view.currentPlus + " 张"
              : !plays.length && canDraw
                ? "无牌可接，摸一张"
                : "";
  const deck = (
    <span className="uno-card-back" data-uno-card-back aria-hidden="true" />
  );
  function submit(action: Action) {
    if (!interactive) return;
    setChoice(undefined);
    act(action);
  }

  return (
    <section
      className="uno-table"
      aria-label="UNO 牌桌"
      data-count={order.length}
      data-playing={view.isStart || undefined}
      data-color={view.isStart ? view.currentColor : 4}
      data-team={view.teamMode || undefined}
    >
      <ul className="uno-seats" aria-label={actor >= 0 ? "其他玩家" : "玩家"}>
        {order.map((index) => {
          const seat = seats[index];
          const count = view.playerCards[index]?.length ?? 0;
          const active = view.isStart && !finished && view.waitFor === index;
          const team = view.teamMode ? view.teams?.[index] : undefined;
          const mate =
            team !== undefined &&
            actor >= 0 &&
            index !== actor &&
            view.teams?.[actor] === team;
          const announced =
            count === 1 &&
            view.lastOpInfo.playerId === index &&
            Boolean(view.lastOpInfo.isSaidUno);
          const status =
            !seat.online && !seat.difficulty
              ? "已离线"
              : view.playerFinish[index]
                ? "第 " + view.playerFinish[index] + " 名"
                : announced
                  ? "UNO"
                  : count + " 张";
          return (
            <li
              key={seat.id ?? index}
              data-guide-target="uno.players"
              data-turn={active || undefined}
              data-team={team}
              data-mate={mate || undefined}
              data-source={
                (view.isStart &&
                  !view.isLeadCard &&
                  view.lastOpInfo.playerId === index) ||
                undefined
              }
            >
              <AvatarSurface
                {...avatar}
                index={index}
                isTurn={active}
                showName={false}
              />
              <div className="uno-seat-info">
                <strong title={seat.name}>{seat.name}</strong>
                <span title={status}>
                  {team !== undefined && (
                    <b className="uno-seat-team" data-team={team}>
                      {team === 0 ? "红队" : "蓝队"}
                    </b>
                  )}
                  {status}
                </span>
              </div>
              {count > 0 && !view.playerFinish[index] && (
                <span className="uno-fan" aria-hidden="true">
                  {Array.from({ length: Math.min(7, count) }, (_, i) => (
                    <i
                      key={i}
                      style={{
                        rotate: (i - (Math.min(7, count) - 1) / 2) * 7 + "deg",
                      }}
                    />
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <UnoTeamPanel view={view} snapshot={snapshot} />
      <section className="uno-playfield" aria-label="公共牌区">
        <div className="uno-message" role="status">
          <h2 key={turn} className="uno-turn" data-guide-target="uno.status">
            {turn}
          </h2>
          {view.isStart && !finished && !pending && !paused && (
            <span className="uno-event" key={snapshot.version}>
              {event}
            </span>
          )}
        </div>
        <div className="uno-piles">
          <Direction key={String(view.currentD)} clockwise={view.currentD} />
          <div className="uno-pile">
            {canDraw ? (
              <button
                type="button"
                data-control="custom"
                className="uno-pile-face uno-deck"
                data-motion-zone="uno.deck"
                aria-label={"从牌堆" + drawLabel}
                onClick={drawOrPass}
              >
                {deck}
              </button>
            ) : (
              <div
                className="uno-pile-face uno-deck"
                data-motion-zone="uno.deck"
              >
                {deck}
              </div>
            )}
            <span>
              牌堆 <b>{view.drawCards.length}</b>
            </span>
          </div>
          <div className="uno-pile">
            <div
              className="uno-pile-face uno-discard"
              data-guide-target="uno.top"
              data-motion-zone="uno.discard"
            >
              {beneath !== undefined && (
                <span className="uno-under" aria-hidden="true">
                  <UnoCard card={beneath} under />
                </span>
              )}
              <UnoCard key="top" card={view.isStart ? view.topCard : -1} />
            </div>
            <div className="uno-current">
              <span data-suit={view.currentColor}>
                {view.isStart ? colors[view.currentColor] : "任意颜色"}
              </span>
              <span
                className="uno-direction"
                role="img"
                aria-label={view.currentD ? "顺时针" : "逆时针"}
              >
                {view.currentD ? "↻" : "↺"}
              </span>
              {view.currentPlus > 0 && <strong>+{view.currentPlus}</strong>}
            </div>
          </div>
        </div>
      </section>

      {actor >= 0 && (
        <section className="uno-hand-area" data-table-region="hand" aria-label="你的手牌">
          <div className="uno-hand-heading">
            <AvatarSurface {...avatar} index={actor} showName={false} />
            <h2>
              你的手牌 <span>{hand.length}</span>
            </h2>
            {actionHint && (
              <span className="uno-selection" role="status">
                {actionHint}
              </span>
            )}
          </div>
          <div className="uno-hand-scroll" ref={scroll}>
            <div
              className="uno-list"
              style={
                { "--intervals": Math.max(1, hand.length - 1) } as CSSProperties
              }
            >
              {hand.map((card, i) => {
                const playable = plays.some((action) => action.card === card);
                return (
                  <UnoCard
                    key={card}
                    fan={
                      (i - (hand.length - 1) / 2) /
                      Math.max(3, (hand.length - 1) / 2)
                    }
                    fresh={recent.includes(card)}
                    card={card}
                    selected={selected === card && !finished}
                    disabled={!interactive || !playable}
                    muted={
                      interactive &&
                      view.isStart &&
                      (view.waitFor === actor || jump) &&
                      !playable
                    }
                    onSelect={() =>
                      setSelection({
                        card: selected === card ? null : card,
                        version: snapshot.version,
                      })
                    }
                  />
                );
              })}
            </div>
          </div>
          {!avatar.replay && !finished && !view.playerFinish[actor] && (
            <div className="uno-actions" data-guide-target="uno.actions">
              {report && (
                <Button disabled={!interactive} onClick={() => submit(report)}>
                  举报未喊 UNO
                </Button>
              )}
              {start ? (
                <Button
                  variant="primary"
                  disabled={!interactive}
                  onClick={() => submit(start)}
                >
                  我先出牌
                </Button>
              ) : (
                <>
                  <Button disabled={!interactive || !draw} onClick={drawOrPass}>
                    {drawLabel}
                  </Button>
                  {canCall && (
                    <Button
                      disabled={!interactive}
                      aria-pressed={wantsUno}
                      onClick={() =>
                        setCall(wantsUno ? undefined : snapshot.version)
                      }
                    >
                      {wantsUno ? "已喊 UNO" : "喊 UNO"}
                    </Button>
                  )}
                  <Button
                    variant="primary"
                    disabled={!interactive || !playOptions.length}
                    onClick={() => {
                      if (playOptions.length === 1) submit(playOptions[0]);
                      else if (selected !== null)
                        setChoice({
                          card: selected,
                          version: snapshot.version,
                        });
                    }}
                  >
                    {playOptions.length > 1
                      ? "选择颜色"
                      : playOptions[0]?.jump
                        ? "抢出相同牌"
                        : "出牌"}
                  </Button>
                </>
              )}
            </div>
          )}
        </section>
      )}

      <Panel
        className="uno-color-sheet"
        overlayClassName="uno-shade"
        open={showChoice}
        onOpenChange={(open) => {
          if (!open) setChoice(undefined);
        }}
        title="选择下一种颜色"
      >
        <div className="uno-color-options">
          {playOptions.map((action) => (
            <button
              key={action.color}
              type="button"
              data-control="custom"
              data-suit={action.color}
              onClick={() => submit(action)}
            >
              <span aria-hidden="true">{marks[action.color]}</span>
              {colors[action.color]}
              <small>
                手中{" "}
                {
                  hand.filter((id) => unoCardFace(id)?.color === action.color)
                    .length
                }{" "}
                张
              </small>
            </button>
          ))}
        </div>
      </Panel>
    </section>
  );
}
