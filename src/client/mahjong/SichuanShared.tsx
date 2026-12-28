import { useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import * as Popover from "@radix-ui/react-popover";
import type { AvatarSurfaceProps } from "../AvatarSurface";
import type { GameSnapshot } from "../OriginalGame";
import type { GameMotion } from "../motion-policy";
import type { Action } from "../../domain/types";
import { tableInteractive } from "../game-sizing/table-state";
import {
  SichuanRules,
  responseChoices,
  kongTiles,
  winScore,
} from "../../domain/mahjong/rules";
import {
  suitNames,
  isTransparent,
  mahjongModeNames,
  tileName,
  tileSuit,
  tileType,
  type MahjongMove,
  type MahjongView,
} from "../../domain/mahjong/types";
import { winningTiles } from "../../domain/mahjong/hand";
import { MahjongTile } from "./MahjongTile";
import { Panel } from "../ui/Controls";

const rules = new SichuanRules(Math.random);

type SichuanResponse = ReturnType<typeof responseChoices>;
type SichuanWaits = ReturnType<typeof winningTiles>;
type SichuanChoice = { move: MahjongMove; label: string };

export interface SichuanTableProps {
  snapshot: GameSnapshot;
  animationRate?: number;
  motion?: GameMotion;
  act: (action: Action) => void;
  replay: boolean;
  onAutoplay?: (enabled: boolean) => void;
  toolbar?: HTMLElement | null;
  avatar: Omit<AvatarSurfaceProps, "index">;
}

export interface SichuanModel {
  snapshot: GameSnapshot;
  act: (action: Action) => void;
  replay: boolean;
  me: number;
  seated: boolean;
  v: MahjongView;
  riichi: boolean;
  washizu: boolean;
  modeName: string;
  phase: MahjongView["phase"];
  hand: number[];
  turn: boolean;
  interactive: boolean;
  title: string;
  selected: number[];
  selectedTile: number;
  canSelectHand: boolean;
  canDiscard: boolean;
  exchangeValid: boolean;
  exchangeSuit: number | undefined;
  handSuitCounts: number[];
  lackRemaining: number;
  choices: SichuanChoice[];
  discard?: SichuanChoice;
  response: SichuanResponse;
  waits: SichuanWaits;
  scoresOpen: boolean;
  setScores: (open: boolean) => void;
  helpOpen: boolean;
  setHelp: (open: boolean) => void;
  inspectSeat: number | null;
  setInspectSeat: (seat: number | null) => void;
  send: (move: MahjongMove) => void;
  toggle: (tile: number) => void;
  handBlockReason: (tile: number) => string | undefined;
}

export function useSichuanModel({
  snapshot,
  act,
  replay,
}: Pick<
  SichuanTableProps,
  "snapshot" | "act" | "replay"
>): SichuanModel | null {
  const [selection, setSelection] = useState({
    key: "",
    tiles: [] as number[],
  });
  const [scoresOpen, setScores] = useState(false);
  const [helpOpen, setHelp] = useState(false);
  const [inspectSeat, setInspectSeat] = useState<number | null>(null);
  const state = snapshot.state?.kind === "scmj" ? snapshot.state : null;
  const v = state?.view ?? null;
  const me = Math.max(0, snapshot.actor);
  // Negative actors watch the game. Seat 0 only anchors
  // the projected layout; it is not the viewer's own seat.
  const seated = snapshot.actor >= 0;
  const waits = useMemo<SichuanWaits>(
    () =>
      v &&
      seated &&
      !v.riichi &&
      v.hands[me].every((t) => t >= 0) &&
      v.hands[me].length % 3 === 1
        ? winningTiles(v.hands[me], v.melds[me], v.lacks[me], v.options)
        : [],
    [v, me, seated],
  );
  if (!state || !v) return null;
  const selectionKey = `${snapshot.actor}:${v.phase}:${v.hands[me].join(",")}:${v.pending?.tile}`;
  const selected = selection.key === selectionKey ? selection.tiles : [];
  const interactive =
    seated &&
    tableInteractive(snapshot, replay) &&
    !snapshot.seats[me].difficulty &&
    !snapshot.seats[me].autoplay;
  const turn = interactive && rules.actors(state).includes(me);
  const phase = v.phase;
  const hand = v.hands[me];
  const riichi = !!v.riichi;
  const washizu = v.options.mode === "washizu";
  const modeName = mahjongModeNames[v.options.mode ?? "sichuan"];
  const choices: SichuanChoice[] =
    riichi && turn
      ? (snapshot.candidates ?? []).flatMap(({ action, label }) =>
          action.type === "scmj-action" ? [{ move: action.move, label }] : [],
        )
      : [];
  const discard = choices.find(
    (choice) =>
      choice.move.type === "discard" && choice.move.tile === selected[0],
  );
  const send = (move: MahjongMove) => {
    if (turn) act({ type: "scmj-action", move });
  };
  const response =
    !riichi && turn && phase === "response" ? responseChoices(v, me) : [];
  const exchangeValid =
    selected.length === 3 && new Set(selected.map(tileSuit)).size === 1;
  const selectedTile = selected[0];
  const exchangeSuit =
    phase === "exchange" && selected.length
      ? tileSuit(selectedTile)
      : undefined;
  const handSuitCounts = suitNames.map(
    (_, suit) =>
      hand.filter((tile) => tile >= 0 && tileSuit(tile) === suit).length,
  );
  const lackRemaining = handSuitCounts[v.lacks[me]] ?? 0;
  const prioritizeLack = !riichi && phase === "play" && lackRemaining > 0;
  const handBlockReason = (tile: number, exchangeTiles = selected) => {
    const suit = tileSuit(tile);
    if (turn && prioritizeLack && suit !== v.lacks[me]) return "请先打缺门";
    if (phase !== "exchange") return;
    if (exchangeTiles.length && suit !== tileSuit(exchangeTiles[0]))
      return "换牌须同花色";
    if (handSuitCounts[suit] < 3) return "这门不足三张";
  };
  const canDiscard =
    turn &&
    phase === "play" &&
    selected.length === 1 &&
    (!prioritizeLack || tileSuit(selectedTile) === v.lacks[me]);
  const canSelectHand =
    interactive &&
    ((phase === "exchange" && !v.exchangeReady[me]) || phase === "play");
  const autoplay =
    seated && !replay && !interactive && !!snapshot.seats[me].autoplay;
  const title =
    phase === "finished"
      ? v.finishedReason
      : phase === "exchange"
        ? !seated
          ? "等待玩家换牌"
          : !interactive
            ? "换牌中"
            : v.exchangeReady[me]
              ? "等待其他玩家换牌"
              : "请选择三张同花色牌"
        : phase === "lack"
          ? !seated
            ? "等待玩家定缺"
            : !interactive
              ? "定缺中"
              : v.lackReady[me]
                ? "等待其他玩家定缺"
                : "请选择要打缺的花色"
          : phase === "response"
            ? turn
              ? v.pending
                ? snapshot.seats[v.pending.actor].name +
                  (v.pending.rob ? "补杠" : "打出") +
                  tileName(v.pending.tile)
                : "可以响应这张牌"
              : "等待响应结算"
            : turn
              ? "轮到你出牌"
              : autoplay && v.turn === me
                ? "托管出牌中"
                : `等待${snapshot.seats[v.turn].name}出牌`;
  const toggle = (tile: number) =>
    setSelection((previous) => {
      const old = previous.key === selectionKey ? previous.tiles : [];
      if (handBlockReason(tile, old)) return previous;
      return {
        key: selectionKey,
        tiles:
          phase === "exchange"
            ? old.includes(tile)
              ? old.filter((t) => t !== tile)
              : old.length < 3
                ? [...old, tile]
                : old
            : old.includes(tile)
              ? []
              : [tile],
      };
    });
  return {
    snapshot,
    act,
    replay,
    me,
    seated,
    v,
    riichi,
    washizu,
    modeName,
    phase,
    hand,
    turn,
    interactive,
    title,
    selected,
    selectedTile,
    canSelectHand,
    canDiscard,
    exchangeValid,
    exchangeSuit,
    handSuitCounts,
    lackRemaining,
    choices,
    discard,
    response,
    waits,
    scoresOpen,
    setScores,
    helpOpen,
    setHelp,
    inspectSeat,
    setInspectSeat,
    send,
    toggle,
    handBlockReason,
  };
}

export function SichuanHeading({
  model,
  onAutoplay,
  onRendererToggle,
  rendererLabel,
  toolbar,
}: {
  model: SichuanModel;
  onAutoplay?: (enabled: boolean) => void;
  onRendererToggle?: () => void;
  rendererLabel?: string;
  toolbar?: HTMLElement | null;
}) {
  const { snapshot, me, replay, setHelp, setScores } = model;
  const [toolsOpen, setToolsOpen] = useState(false);
  const controls = (
    <>
      {onAutoplay && !replay && !snapshot.finished && snapshot.actor >= 0 && (
        <button onClick={() => onAutoplay(!snapshot.seats[me].autoplay)}>
          {snapshot.seats[me].autoplay ? "取消托管" : "托管"}
        </button>
      )}
      <button onClick={() => setHelp(true)}>牌桌规则</button>
      <button onClick={() => setScores(true)}>结算明细</button>
      {onRendererToggle && (
        <button onClick={onRendererToggle} aria-label={rendererLabel}>
          {rendererLabel}
        </button>
      )}
    </>
  );
  if (toolbar)
    return createPortal(
      <Popover.Root open={toolsOpen} onOpenChange={setToolsOpen}>
        <Popover.Trigger type="button">牌桌工具</Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            className="ui-popover scmj-tools-menu"
            aria-label="麻将牌桌工具"
            align="end"
            sideOffset={6}
            onClick={(event) => {
              if ((event.target as HTMLElement).closest("button"))
                setToolsOpen(false);
            }}
          >
            {controls}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>,
      toolbar,
    );
  return (
    <header className="scmj-heading">
      <div>{controls}</div>
    </header>
  );
}

export function SichuanCenter({
  model,
  recent,
}: {
  model: SichuanModel;
  recent?: string;
}) {
  const { snapshot, v, phase, title, modeName } = model;
  return (
    <div
      className="scmj-center"
      data-direction={
        phase === "play" || phase === "response"
          ? ["south", "east", "north", "west"][
              ((v.pending?.actor ?? v.turn) - model.me + 4) % 4
            ]
          : undefined
      }
    >
      <i className="scmj-turn-light" aria-hidden="true" />
      <span>
        <span
          data-motion-zone="scmj.wall"
          className="scmj-wall"
          aria-hidden="true"
        >
          <MahjongTile tile={-1} />
        </span>
        余牌 <strong>{v.wall.length}</strong>
      </span>
      <strong role="status">{v.pending && recent ? recent : title}</strong>
      {recent && !v.pending ? (
        <small className="scmj-recent" role="status" title={recent}>
          {recent}
        </small>
      ) : (
        <small>{v.pending && !model.turn ? "等待回应" : modeName}</small>
      )}
      {v.match && (
        <div className="scmj-match" data-guide-target="scmj.match">
          <strong>
            {phase === "finished"
              ? v.match.over
                ? "东风战结束"
                : `下一局 · 东风 ${v.match.round} 局`
              : `东风 ${v.match.round} 局`}{" "}
            · {v.match.honba} 本场
          </strong>
          <span>庄家 {snapshot.seats[v.dealer].name}</span>
        </div>
      )}
      {v.riichi && (
        <div className="scmj-dora">
          <span>宝牌指示</span>
          {v.riichi.dora.map((tile) => (
            <MahjongTile key={tile} tile={tile} />
          ))}
          {v.riichi.ura.length > 0 && (
            <>
              <span>里宝牌指示</span>
              {v.riichi.ura.map((tile) => (
                <MahjongTile key={tile} tile={tile} />
              ))}
            </>
          )}
        </div>
      )}
      {phase === "exchange" && (
        <small>
          换牌方向：
          {v.direction === 1 ? "下家" : v.direction === 2 ? "对家" : "上家"}
        </small>
      )}
      {v.pending && (
        <div className="scmj-last" key={v.pending.tile}>
          <MahjongTile tile={v.pending.tile} />
        </div>
      )}
      {v.wins.length > 0 && (
        <span className="scmj-win-count">{v.wins.length} 家已胡</span>
      )}
    </div>
  );
}

export function SichuanStatusChips({ model }: { model: SichuanModel }) {
  const { snapshot, v, phase, title } = model;
  return (
    <div className="scmj-3d-chips">
      <strong role="status">{title}</strong>
      {phase === "exchange" && (
        <span>
          换牌方向：
          {v.direction === 1 ? "下家" : v.direction === 2 ? "对家" : "上家"}
        </span>
      )}
      {v.pending && (
        <span>
          {snapshot.seats[v.pending.actor].name}
          {v.pending.rob ? "补杠" : v.pending.declaration ? "宣告立直" : "出牌"}
          {tileName(v.pending.tile)}
        </span>
      )}
      {v.wins.length > 0 && (
        <span className="scmj-win-count">{v.wins.length} 家已胡</span>
      )}
      <div className="scmj-3d-seats" aria-label="玩家分数">
        {snapshot.seats.map((seat, index) => (
          <span
            key={index}
            data-current={
              phase === "play" && v.turn === index ? "true" : undefined
            }
          >
            {seat.name} {v.scores[index].toLocaleString("zh-CN")}
          </span>
        ))}
      </div>
    </div>
  );
}

export function SichuanActions({ model }: { model: SichuanModel }) {
  const countId = useId();
  const {
    snapshot,
    act,
    v,
    me,
    seated,
    phase,
    turn,
    interactive,
    selected,
    selectedTile,
    canDiscard,
    exchangeValid,
    exchangeSuit,
    handSuitCounts,
    lackRemaining,
    choices,
    discard,
    response,
    riichi,
    setScores,
    send,
  } = model;
  // Only count exposed, identifiable tiles. A claimed tile may still be
  // referenced in both areas during a transition.
  const publicCount = canDiscard
    ? new Set(
        [
          ...v.rivers.flat(),
          ...v.melds.flatMap((groups) =>
            groups.flatMap((group) => group.tiles),
          ),
        ].filter(
          (tile) => tile >= 0 && tileType(tile) === tileType(selectedTile),
        ),
      ).size
    : 0;
  return (
    <div className="scmj-actions" data-guide-target="scmj.actions">
      {turn && phase === "lack" && (
        <>
          <span className="scmj-hand-hint scmj-lack-hint">
            选定后，先打这一门
          </span>
          {suitNames.map((name, suit) => (
            <button
              key={name}
              className="primary-button scmj-lack-choice"
              data-guide-target="scmj.lack-option"
              data-guide-id={suit}
              aria-label={`定缺${name}`}
              aria-describedby={`${countId}-${suit}`}
              onClick={() => send({ type: "lack", suit })}
            >
              定缺{name}
              <small id={`${countId}-${suit}`}>
                手牌 {handSuitCounts[suit]} 张
              </small>
            </button>
          ))}
        </>
      )}
      {turn && phase === "exchange" && (
        <>
          <span className="scmj-hand-hint" role="status">
            {exchangeSuit === undefined ? "同花色" : suitNames[exchangeSuit]}{" "}
            {selected.length} / 3
          </span>
          <button
            className="primary-button"
            data-guide-target="scmj.exchange"
            disabled={!exchangeValid}
            onClick={() =>
              send({
                type: "exchange",
                tiles: [...selected].sort((a, b) => a - b),
              })
            }
          >
            确认换三张
          </button>
        </>
      )}
      {v.match && phase === "finished" && !v.match.over && interactive && (
        <button
          className="primary-button"
          onClick={() => act({ type: "scmj-action", move: { type: "next" } })}
        >
          开始下一局
        </button>
      )}
      {riichi && turn && phase === "play" && (
        <button
          className="primary-button"
          disabled={!discard}
          onClick={() => {
            if (discard) send(discard.move);
          }}
        >
          {discard ? "打出" + tileName(selectedTile) : "出牌"}
        </button>
      )}
      {choices
        .filter(
          ({ move }) =>
            move.type !== "discard" &&
            (move.type !== "riichi" || move.tile === selectedTile),
        )
        .map(({ move, label }) => (
          <button key={JSON.stringify(move)} onClick={() => send(move)}>
            {label}
          </button>
        ))}
      {!riichi && turn && phase === "play" && (
        <>
          {canDiscard && publicCount > 0 ? (
            <span className="scmj-hand-hint" role="status">
              桌上已有 {publicCount} 张{tileName(selectedTile)}
            </span>
          ) : (
            lackRemaining > 0 && (
              <span className="scmj-hand-hint" role="status">
                先打缺门 · {suitNames[v.lacks[me]]}还剩 {lackRemaining} 张
              </span>
            )
          )}
          <button
            className="primary-button"
            data-guide-target="scmj.discard"
            disabled={!canDiscard}
            onClick={() => send({ type: "discard", tile: selectedTile })}
          >
            {canDiscard ? "打出" + tileName(selectedTile) : "出牌"}
          </button>
          {kongTiles(v, me).map((tile) => (
            <button
              key={tile}
              data-guide-target="scmj.action"
              data-guide-id={`kong-${tile}`}
              onClick={() => send({ type: "kong", tile })}
            >
              杠 {tileName(tile)}
            </button>
          ))}
          {winScore(v, me, true) && (
            <button
              className="primary-button"
              data-guide-target="scmj.action"
              data-guide-id="win"
              onClick={() => send({ type: "win" })}
            >
              自摸胡牌
            </button>
          )}
        </>
      )}
      {response.map((choice) => (
        <button
          key={choice}
          className={choice === "win" ? "primary-button" : ""}
          data-guide-target="scmj.action"
          data-guide-id={`respond-${choice}`}
          onClick={() => send({ type: "respond", choice })}
        >
          {{ pass: "过", pong: "碰", kong: "杠", win: "胡" }[choice]}
        </button>
      ))}
      {!turn &&
        phase !== "finished" &&
        (!seated || v.wins.some((w) => w.player === me)) && (
          <span className="muted">
            {!seated
              ? snapshot.seats.every((s) => s.difficulty || s.autoplay)
                ? "全 AI 观战"
                : "观战中"
              : "你已胡牌，可以继续观战"}
          </span>
        )}
      {phase === "finished" && (
        <button className="primary-button" onClick={() => setScores(true)}>
          查看本局结算
        </button>
      )}
    </div>
  );
}

export function SichuanHand({ model }: { model: SichuanModel }) {
  const {
    v,
    me,
    seated,
    hand,
    selected,
    canSelectHand,
    choices,
    riichi,
    washizu,
    toggle,
    handBlockReason,
  } = model;
  const drawn =
    seated &&
    v.phase === "play" &&
    v.turn === me &&
    v.lastDraw?.actor === me &&
    v.lastDraw.tile >= 0 &&
    hand.includes(v.lastDraw.tile) &&
    v.events.some((event) => event.type === "draw" && event.actor === me)
      ? v.lastDraw.tile
      : undefined;
  const rack =
    drawn === undefined ? hand : [...hand.filter((t) => t !== drawn), drawn];
  const responseTile = model.response.some(
    (choice) => choice === "pong" || choice === "kong",
  )
    ? v.pending?.tile
    : undefined;
  // Dragging changes only the selection. A horizontal scrollable hand keeps
  // native scrolling, and the exchange phase keeps its multi-select taps.
  const drag = useRef<{
    pointer: number;
    x: number;
    y: number;
    moved: boolean;
    hand: number[];
    over?: HTMLButtonElement;
  }>();
  const skipClick = useRef(false);
  const stop = () => {
    drag.current?.over?.removeAttribute("data-preview");
    drag.current = undefined;
  };
  return (
    <div
      className="scmj-hand"
      data-guide-target="scmj.hand"
      onPointerDownCapture={() => {
        skipClick.current = false;
      }}
      onPointerMove={(event) => {
        const d = drag.current;
        if (!d || d.pointer !== event.pointerId) return;
        if (
          !d.moved &&
          Math.hypot(event.clientX - d.x, event.clientY - d.y) < 9
        )
          return;
        d.moved = true;
        const button = document
          .elementFromPoint(event.clientX, event.clientY)
          ?.closest<HTMLButtonElement>("button.scmj-tile");
        if (button === d.over) return;
        d.over?.removeAttribute("data-preview");
        d.over =
          button &&
          !button.disabled &&
          button.parentElement === event.currentTarget
            ? button
            : undefined;
        d.over?.setAttribute("data-preview", "");
      }}
      onPointerUp={(event) => {
        const d = drag.current;
        if (!d || d.pointer !== event.pointerId) return;
        if (d.moved) {
          skipClick.current = true;
          if (
            d.over &&
            d.hand === hand &&
            canSelectHand &&
            v.phase === "play" &&
            !d.over.disabled
          ) {
            const target = Number(d.over.dataset.tile);
            if (hand.includes(target) && !selected.includes(target))
              toggle(target);
          }
        }
        stop();
      }}
      onPointerCancel={stop}
      onLostPointerCapture={stop}
    >
      {rack.map((tile, i) => {
        const fresh = drawn === tile;
        const blocked =
          canSelectHand && tile >= 0 ? handBlockReason(tile) : undefined;
        return (
          <button
            type="button"
            key={tile < 0 ? i : tile}
            className={`scmj-tile ${selected.includes(tile) ? "is-selected" : ""} ${seated && tile >= 0 && tileSuit(tile) === v.lacks[me] ? "is-lack" : ""}`}
            disabled={
              !canSelectHand ||
              tile < 0 ||
              !!blocked ||
              (riichi &&
                !choices.some(
                  ({ move }) => move.type === "discard" && move.tile === tile,
                ))
            }
            aria-label={
              tileName(tile) +
              (washizu && tile >= 0
                ? isTransparent(tile)
                  ? "，透明牌"
                  : "，暗牌"
                : "") +
              (fresh ? "，刚摸到" : "") +
              (blocked ? `，${blocked}` : "")
            }
            data-fresh={fresh || undefined}
            data-tile={tile >= 0 ? tile : undefined}
            data-match={
              (responseTile !== undefined &&
                tile >= 0 &&
                tileType(tile) === tileType(responseTile)) ||
              undefined
            }
            onPointerDown={(event) => {
              const row = event.currentTarget.parentElement;
              if (
                !event.isPrimary ||
                event.button !== 0 ||
                v.phase !== "play" ||
                !row ||
                row.scrollWidth > row.clientWidth + 1
              )
                return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = {
                pointer: event.pointerId,
                x: event.clientX,
                y: event.clientY,
                moved: false,
                hand,
              };
            }}
            data-hand-blocked={blocked ? true : undefined}
            aria-pressed={selected.includes(tile)}
            data-motion-key={tile >= 0 ? `scmj-tile-${tile}` : undefined}
            onClick={(event) => {
              if (!skipClick.current || event.detail === 0) toggle(tile);
              skipClick.current = false;
            }}
          >
            <MahjongTile
              tile={tile}
              transparent={washizu && isTransparent(tile)}
            />
            {fresh && <i className="scmj-fresh-notch" aria-hidden="true" />}
            {seated && tile >= 0 && tileSuit(tile) === v.lacks[me] && (
              <span className="scmj-lack-mark">缺</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function SichuanFooter({ model }: { model: SichuanModel }) {
  const { v, me, seated, riichi, waits } = model;
  if (!seated) return null;
  return (
    <footer className="scmj-footer">
      {!riichi && (
        <span data-guide-target="scmj.lack">
          定缺：{v.lacks[me] < 0 ? "未选" : suitNames[v.lacks[me]]}
        </span>
      )}
      {waits.length > 0 && (
        <details>
          <summary>听牌提示</summary>
          {waits.map((w) => (
            <span key={w.type}>
              {tileName(w.type * 4)} · {w.score.labels.join("、")}{" "}
            </span>
          ))}
        </details>
      )}
    </footer>
  );
}

export function SichuanPanels({ model }: { model: SichuanModel }) {
  const {
    snapshot,
    v,
    modeName,
    washizu,
    riichi,
    scoresOpen,
    setScores,
    helpOpen,
    setHelp,
    inspectSeat,
    setInspectSeat,
  } = model;
  return (
    <>
      {washizu && inspectSeat !== null && (
        <Panel
          className="scmj-sheet"
          overlayClassName="scmj-shade"
          open
          onOpenChange={(open) => {
            if (!open) setInspectSeat(null);
          }}
          title={`${snapshot.seats[inspectSeat].name} · 公开手牌`}
        >
          <div className="scmj-inspect-hand">
            {v.hands[inspectSeat].map((tile, index) => (
              <span key={index} aria-label={tileName(tile)}>
                <MahjongTile tile={tile} transparent={isTransparent(tile)} />
              </span>
            ))}
          </div>
        </Panel>
      )}
      <Panel
        className="scmj-sheet"
        overlayClassName="scmj-shade"
        open={scoresOpen}
        onOpenChange={setScores}
        title={`${modeName} · 结算明细`}
      >
        <div className="scmj-score" data-guide-target="scmj.payments">
          {snapshot.seats.map((seat, i) => {
            const win = v.wins.find((w) => w.player === i);
            return (
              <p className="scmj-total" key={i}>
                <strong>{seat.name}</strong>
                <span>
                  {win?.labels.join("、")}
                  {riichi &&
                    win &&
                    ` · ${win.fan} 番${win.fu ? ` ${win.fu} 符` : ""} · ${win.value} 点`}
                </span>
                <b data-gain={v.scores[i] > 0 || undefined}>
                  {v.scores[i] > 0 ? "+" : ""}
                  {v.scores[i]} 分
                </b>
              </p>
            );
          })}
          {!v.payments.length && <p className="muted">本局尚无分数转移。</p>}
          {v.payments.map((p, i) => (
            <p key={i}>
              {snapshot.seats[p.from].name} → {snapshot.seats[p.to].name}：
              {p.amount} 分 · {p.reason}
            </p>
          ))}
        </div>
      </Panel>
      <Panel
        className="scmj-sheet"
        overlayClassName="scmj-shade"
        open={helpOpen}
        onOpenChange={setHelp}
        title={`${modeName} · 本房规则`}
      >
        {washizu ? (
          <p>
            四人透明立直单局。每种牌有三张透明牌、一张暗牌。他家只能看到你的透明手牌。支持吃、碰、杠、立直与振听，按番符计分。多人可荣和同一张牌，立直棒归顺位最接近的和家。流局按听牌结算并退还本局立直棒。
          </p>
        ) : riichi ? (
          <p>
            四人日本立直东风战。136
            张牌，含赤五、宝牌、立直、振听、吃碰杠与番符计分。门清听牌且点数足够时可立直；无役不能荣和，振听只能自摸。每局结束显示下一局与本场，庄家和牌连庄、非庄家和牌轮庄，立直棒跨局保留，东四局结束或点数跌到负数时结束。
          </p>
        ) : (
          <>
            <p>
              108
              张万筒条，四人桌；不能吃，只能碰、杠、胡。换三张后同时定缺，有缺门牌必须先打缺门，未打缺不能胡。
            </p>
            <p>
              第一家胡牌后离场，其余继续。三家胡牌或牌墙耗尽结束；一张牌可被多家胡，胡优先于碰杠。
            </p>
            <p>
              平胡 0 番；对对胡 1 番；金钩钓额外 1 番；七对 2
              番，龙七对每组四张额外 1 番；清一色加 2 番，普通胡型每根加 1
              番。龙七对的四张不再重复算根。
            </p>
            <p>
              杠上花、杠上炮、抢补杠和海底各加 1 番。每次胡牌基础为 2
              的番数次方，{v.options.cap} 番封顶；自摸
              {v.options.selfDraw === "base"
                ? "每位付款者加付 1 底分"
                : "加 1 番后按封顶计算"}
              。
            </p>
            <p>
              暗杠每位未胡者付 2 分，补杠各付 1 分，点杠者付 2
              分。流局未打缺者付给未胡且已打缺者封顶分；未听者向听牌者付其最大可胡分，未听者退回杠费。已胡者不参与流局查叫。
            </p>
            <p>
              过胡后，同一轮只能胡更高番，摸牌或碰杠轮到自己后重置。不启用呼叫转移、天地胡、幺九将对和末四张强制胡牌。
            </p>
          </>
        )}
      </Panel>
    </>
  );
}
