import { drawAfterPlay, tileTravel } from "../table-cues";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { tileName, type MahjongView } from "../../domain/mahjong/types";
import type { GameSnapshot } from "../OriginalGame";
import { gameMotionEvents } from "../game-motion-events";
import type { GameMotion } from "../motion-policy";
import { MahjongTile } from "./MahjongTile";

type Play = {
  type: "discard" | "pong" | "chi" | "kong" | "win";
  actors: number[];
  from?: number;
  tile: number;
  verb: string;
  summary: string;
  name: string;
  source: string;
};

// The player who just acted is often not the player whose turn it is now.
// Use only projected events. In particular, never infer a concealed kong
// from the other player's rack or from the replacement draw.
function describe(
  view: MahjongView,
  name: (id: number) => string,
  last?: MahjongView["pending"],
): Play | undefined {
  const event = view.events.find(
    (e) => e.type !== "draw" && e.type !== "exchange",
  );
  const pending = view.pending ?? last;
  const type = pending ? "discard" : event?.type;
  if (!type || type === "draw" || type === "exchange") return;
  const actor = pending?.actor ?? event!.actor;
  const tile = pending?.tile ?? event!.tiles[0] ?? -1;
  const from = pending ? undefined : event?.from;
  const actors =
    type === "win"
      ? view.events.filter((e) => e.type === "win").map((e) => e.actor)
      : [actor];
  let verb: string;
  switch (type) {
    case "discard":
      verb = pending?.rob ? "补杠" : pending?.declaration ? "立直" : "打出";
      break;
    case "chi":
      verb = "吃";
      break;
    case "pong":
      verb = "碰";
      break;
    case "win":
      verb = from === actor ? "自摸" : "胡";
      break;
    case "kong":
      verb =
        from !== undefined && from !== actor
          ? "明杠"
          : tile >= 0 &&
              view.melds[actor].some(
                (m) => m.type === "added" && m.tiles.includes(tile),
              )
            ? "补杠"
            : "暗杠";
  }
  const robbed =
    type === "win" &&
    view.wins.some(
      (w) => actors.includes(w.player) && w.labels.includes("抢杠胡"),
    );
  const who = actors.map(name).join("、");
  const source = from !== undefined && from !== actor ? name(from) : "";
  const what = tile < 0 ? "" : tileName(tile);
  const action = verb === "明杠" ? "杠" : verb;
  const summary =
    actors.length > 1
      ? source +
        (robbed ? "补杠" : "打出") +
        what +
        (actors.length === 2 ? "，一炮双响" : "，一炮三响")
      : robbed
        ? who + "抢杠胡" + what
        : source
          ? who + action + "了" + source + "的" + what
          : who + verb + what;
  return {
    type,
    actors,
    from,
    tile,
    verb,
    name: who,
    source:
      source &&
      (type !== "win" ? "来自" + source : source + (robbed ? "补杠" : "点炮")),
    summary,
  };
}

export function usePublicPlay(snapshot: GameSnapshot) {
  const v = snapshot.state?.kind === "scmj" ? snapshot.state.view : null;
  const [prior, setPrior] = useState<{
    key: string;
    pending: MahjongView["pending"];
  }>();
  const table = [
    snapshot.room,
    snapshot.playId,
    snapshot.actor,
    v?.match?.round,
  ].join(":");
  const pending = v?.pending;
  // Passing creates a draw-only frame. Keep the discard for this one turn,
  // but never carry it through a seek, a different player or a new deal.
  useEffect(() => {
    if (pending) setPrior({ key: table + ":" + snapshot.version, pending });
  }, [pending, table, snapshot.version]);
  if (!v) return;
  const passed =
    prior?.key === table + ":" + (snapshot.version - 1) &&
    v.events.length === 1 &&
    v.events[0].type === "draw" &&
    !v.lastDraw?.kong;
  return describe(
    v,
    (id) => (id === snapshot.actor ? "你" : snapshot.seats[id].name),
    passed ? prior.pending : null,
  );
}

const rackKey = (id: number) => '[data-motion-zone="scmj.rack.' + id + '"]';
const avatarKey = (id: number) => '[data-game-avatar="' + id + '"]';
const center = (r: DOMRect) => ({
  x: r.left + r.width / 2,
  y: r.top + r.height / 2,
});
const clamp = (n: number, min: number, max: number) =>
  Math.max(min, Math.min(max, n));
function measure(board: Element) {
  const positions = new Map<string, DOMRect>();
  for (const node of board.querySelectorAll<HTMLElement>(
    "[data-motion-key],[data-game-avatar],[data-motion-zone]",
  )) {
    const rect = node.getBoundingClientRect();
    if (!rect.width) continue;
    const key = node.dataset.motionKey;
    if (key) positions.set(key, rect);
    else if (node.dataset.gameAvatar)
      positions.set(`[data-game-avatar="${node.dataset.gameAvatar}"]`, rect);
    else if (node.dataset.motionZone)
      positions.set(`[data-motion-zone="${node.dataset.motionZone}"]`, rect);
  }
  return positions;
}

// Hold the large face between the acting seat and the centre, leaving the
// response buttons accessible. Phone seats are all along the top edge.
function showPlay(
  mark: HTMLElement,
  play: Play,
  board: HTMLElement,
  before: ReturnType<typeof measure>,
  effects: Animation[],
  rate: number,
  enhanced: boolean,
) {
  const actor = play.actors[0],
    win = play.type === "win",
    discard = play.type === "discard";
  const seat = board.querySelector<HTMLElement>(
    '[data-seat="' + actor + '"] .scmj-player',
  )!;
  mark.classList.add("game-motion-copy");
  const seatBox = seat.getBoundingClientRect();
  const hub = board.querySelector(".scmj-center")!.getBoundingClientRect();
  const area = mark.parentElement!.getBoundingClientRect();
  const { x, y } = center(hub),
    home = center(seatBox);
  const halfW = mark.offsetWidth / 2,
    halfH = mark.offsetHeight / 2;
  const bottom = board
    .querySelector(".scmj-actions")!
    .getBoundingClientRect().top;
  const self = !!seat.closest(".scmj-south");
  const compact = area.height < 460;
  const crowded = play.actors.length > 1;
  const fx =
    crowded || self || seat.closest(".scmj-north")
      ? x
      : x + (home.x - x) * (compact ? 0.83 : 0.55);
  const fy =
    compact || crowded
      ? hub.top - halfH - 12
      : self
        ? hub.bottom + halfH + 12
        : y + (home.y - y) * 0.55;
  mark.style.left =
    clamp(fx - area.left, halfW + 6, area.width - halfW - 6) + "px";
  mark.style.top =
    clamp(
      fy - area.top,
      halfH + 6,
      Math.min(bottom - area.top, area.height) - halfH - 7,
    ) + "px";
  const duration = tileTravel(play.type) / rate;
  const face = mark.querySelector<HTMLElement>(".scmj-show-face")!;
  const frame = mark.querySelector<HTMLElement>(".scmj-brush")!;
  const rect = face.getBoundingClientRect(),
    focus = center(rect);
  const key = "scmj-tile-" + play.tile;
  const start =
    before.get(key) ??
    before.get(rackKey(play.from ?? actor)) ??
    before.get(avatarKey(play.from ?? actor)) ??
    seatBox;
  const landing = win
    ? null
    : play.tile < 0
      ? seat.closest(".scmj-seat")?.querySelector(".scmj-meld:last-child")
      : board.querySelector<HTMLElement>('[data-motion-key="' + key + '"]');
  const end = landing?.getBoundingClientRect() ?? seatBox;
  const tilt = home.x > x ? 1 : -1;
  const at = (box: DOMRect, scale: number, angle: number) => {
    const point = center(box);
    return `translate(${point.x - focus.x}px,${point.y - focus.y}px) rotate(${angle}deg) scale(${scale})`;
  };
  const release = discard ? 0.73 : 0.76;
  const animate = (node: Element, frames: Keyframe[]) => {
    const effect = node.animate(frames, { duration });
    effects.push(effect);
    return effect;
  };
  // Hand off from the moving tile to the fixed preview without displaying two copies.
  for (const preview of board.querySelectorAll(".scmj-last,.scmj-recent"))
    animate(preview, [
      { opacity: 0 },
      { opacity: 0, offset: 0.83 },
      { opacity: 1 },
    ]);
  const travel = animate(face, [
    {
      transform: at(
        start,
        clamp(start.width / rect.width, 0.32, 0.86),
        tilt * 13,
      ),
      opacity: 0.7,
      easing: "cubic-bezier(.12,.63,.28,1)",
    },
    {
      transform: "translateY(-6px) rotate(" + -tilt * 4 + "deg) scale(1.09)",
      opacity: 1,
      offset: 0.23,
    },
    { transform: "none", opacity: 1, offset: 0.33 },
    {
      transform: "none",
      opacity: 1,
      offset: release,
      easing: "cubic-bezier(.62,.02,.85,.57)",
    },
    {
      transform: at(end, clamp(end.width / rect.width, 0.22, 0.69), 0),
      opacity: win ? 0 : 1,
      offset: 0.95,
    },
    { transform: at(end, 0.28, 0), opacity: 0 },
  ]);
  travel.onfinish = () => mark.classList.remove("game-motion-copy");
  animate(frame, [
    { opacity: 0, transform: "scale(.72)" },
    {
      opacity: 0,
      transform: "scale(.72)",
      offset: 0.09,
      easing: "cubic-bezier(.12,.84,.3,1)",
    },
    { opacity: 1, transform: "scale(1.06)", offset: 0.25 },
    { opacity: 1, transform: "none", offset: 0.33 },
    { opacity: 1, transform: "none", offset: release },
    { opacity: 0, transform: "translateY(-5px) scale(.97)", offset: 0.92 },
    { opacity: 0 },
  ]);
  if (!discard) {
    animate(mark.querySelector("b")!, [
      { opacity: 0, transform: "scale(2.1) rotate(-18deg)" },
      { opacity: 0, transform: "scale(2.1) rotate(-18deg)", offset: 0.1 },
      { opacity: 1, transform: "scale(.9) rotate(-6deg)", offset: 0.24 },
      { opacity: 1, transform: "scale(1.08) rotate(-9deg)", offset: 0.31 },
      { opacity: 1, transform: "rotate(-7deg)", offset: 0.4 },
      { opacity: 1, transform: "rotate(-7deg)" },
    ]);
  }
  if (enhanced || win)
    animate(mark.querySelector("i")!, [
      { opacity: 0, transform: "scale(.3)" },
      { opacity: 0.92, transform: "scale(.55)", offset: 0.23 },
      { opacity: 0, transform: "scale(1.6)", offset: 0.66 },
      { opacity: 0 },
    ]);
  if (landing) {
    animate(landing, [
      { opacity: 0 },
      { opacity: 0, offset: 0.91 },
      {
        opacity: 1,
        transform: "translateY(2px) scale(1.14,.92)",
        offset: 0.96,
      },
      { opacity: 1, transform: "none" },
    ]);
    effects.push(
      landing.animate(
        [
          {
            filter: "brightness(1.32)",
            boxShadow: "0 0 0 3px #ffcf70,0 0 20px #ffbd4a",
          },
          { filter: "none" },
        ],
        { delay: duration * 0.95, duration: 320 / rate },
      ),
    );
  }
  return duration;
}
const useBoardLayout =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

// Only the tile face already rendered for this player may leave its slot.
// Rivals' draws always use a back, including when extra information is public.
export function MahjongMotion({
  snapshot,
  play,
  rate = 1,
  game = "baseline",
}: {
  snapshot: GameSnapshot;
  play?: Play;
  rate?: number;
  game?: GameMotion;
}) {
  const mark = useRef<HTMLDivElement>(null);
  rate = clamp(rate, 0.25, 4);
  const ref = useRef<HTMLDivElement>(null);
  const previous = useRef<{
    snapshot: GameSnapshot;
    boxes: ReturnType<typeof measure>;
  }>();
  useBoardLayout(() => {
    const layer = ref.current,
      board = layer?.closest<HTMLElement>(".scmj-board");
    if (!layer || !board || snapshot.state?.kind !== "scmj") return;
    const last = previous.current;

    const fresh = board.querySelector<HTMLElement>(".scmj-tile[data-fresh]");
    if (
      fresh &&
      fresh.parentElement &&
      last?.snapshot.version !== snapshot.version
    ) {
      const row = fresh.parentElement,
        box = fresh.getBoundingClientRect(),
        limit = row.getBoundingClientRect();
      if (box.left < limit.left || box.right > limit.right)
        row.scrollLeft += box.left - limit.left - row.clientWidth / 2;
    }
    // Keep the newest public tile visible without scrolling the page or
    // resetting the other seats when the player is inspecting a river.
    if (last?.snapshot.version !== snapshot.version) {
      const recent = board.querySelector<HTMLElement>(".scmj-river .is-last");
      if (recent?.parentElement) {
        const river = recent.parentElement;
        river.scrollTop = river.scrollHeight;
        river.scrollLeft = river.scrollWidth;
      }
    }
    const boxes = measure(board);
    previous.current = { snapshot, boxes };
    if (
      game === "reduced" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const effects: Animation[] = [];
    const banner = mark.current;
    const cancel = () => {
      effects.forEach((effect) => effect.cancel());
      banner?.classList.remove("game-motion-copy");
      layer.replaceChildren();
    };
    const update = () => {
      cancel();
      previous.current = { snapshot, boxes: measure(board) };
    };
    board.addEventListener("pointerdown", update, true);
    const onScroll = (event: Event) => {
      if (
        event.target instanceof HTMLElement &&
        event.target.classList.contains("scmj-hand")
      )
        update();
    };
    board.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", update);
    if (
      last?.snapshot.state &&
      last.snapshot.room === snapshot.room &&
      last.snapshot.playId === snapshot.playId &&
      last.snapshot.actor === snapshot.actor &&
      last.snapshot.version + 1 === snapshot.version &&
      last.snapshot.state.kind === "scmj" &&
      last.snapshot.state.view.sequence !== snapshot.state.view.sequence
    ) {
      const events = gameMotionEvents(
        last.snapshot.state,
        snapshot.state,
        snapshot.actor,
      );
      // The draw stands at the end of the rack. Once a tile leaves, slide
      // the remaining faces to their new positions without moving hit areas.
      if (events.length) {
        for (const tile of last.snapshot.state.view.hands[snapshot.actor] ??
          []) {
          if (tile < 0) continue;
          const key = "scmj-tile-" + tile;
          const from = last.boxes.get(key),
            to = boxes.get(key);
          if (!from || !to || Math.abs(from.width - to.width) > 1) continue;
          const dx = from.x - to.x,
            dy = from.y - to.y;
          if (Math.hypot(dx, dy) < 2) continue;
          const node = board.querySelector<SVGElement>(
            '.scmj-hand [data-motion-key="' + key + '"] svg',
          );
          if (!node) continue;
          // A tile wrapping between rows must not sweep across both rows.
          const wrap = Math.abs(dy) > to.height * 0.7;
          effects.push(
            node.animate(
              [
                {
                  translate: wrap ? "0 -7px" : dx + "px " + dy + "px",
                  opacity: wrap ? 0.3 : 1,
                },
                { translate: "0 0", opacity: 1 },
              ],
              {
                duration: (wrap ? 165 : 245) / rate,
                delay: 55 / rate,
                fill: "backwards",
                easing: "cubic-bezier(.2,.76,.22,1)",
              },
            ),
          );
        }
      }
      const origin = layer.getBoundingClientRect();
      const view = snapshot.state.view;
      const spotlight =
        play && banner && view.events.some((e) => e.type === play.type)
          ? showPlay(
              banner,
              play,
              board,
              last.boxes,
              effects,
              rate,
              game === "enhanced",
            )
          : 0;
      const exchange = view.events.some((e) => e.type === "exchange");
      let step = 0;
      for (const event of events) {
        if (event.type !== "draw" && event.type !== "card") continue;
        const draw = event.type === "draw";
        const tile = event.card;
        if (!draw && spotlight && play?.tile === tile) continue;
        const rival = draw && !event.reveal && !exchange;
        const rackEnd = rival
          ? board.querySelector<HTMLElement>(
              rackKey(event.actor) + " > span:last-child",
            )
          : null;
        const to = rackEnd?.offsetWidth
          ? rackEnd
          : board.querySelector<HTMLElement>(event.target);
        const start =
          last.boxes.get(event.source) ?? last.boxes.get("scmj-tile-" + tile);
        const svg = draw
          ? board.querySelector(".scmj-wall svg")
          : to?.querySelector("svg");
        if (!start || !to || !svg) continue;
        const rect = to.getBoundingClientRect();
        if (!rect.width || !rect.height) continue;
        const { x, y } = center(rect);
        const dx = center(start).x - x,
          dy = center(start).y - y;
        const width = clamp(rect.width, 28, 62);
        const ghost = svg.cloneNode(true) as SVGElement;
        ghost.dataset.tileTravel = draw ? "draw" : "meld";
        ghost.classList.add("game-motion-copy");
        ghost.dataset.motionEvent = event.type;
        Object.assign(ghost.style, {
          left: x - origin.left + "px",
          top: y - origin.top + "px",
          width: width + "px",
        });
        layer.append(ghost);
        const tilt = dx > 0 ? 10 : -10;
        const delay =
          draw && !exchange
            ? spotlight * drawAfterPlay
            : spotlight * 0.41 + Math.min(step++ * 36, 120) / rate;
        const duration = (draw ? 330 : 276) / rate;
        const flip = draw && !rival && !exchange;
        const flight = ghost.animate(
          [
            {
              transform: `translate(${dx}px,${dy}px) rotate(${tilt}deg) scale(.57)`,
              opacity: 0,
              easing: "cubic-bezier(.24,.02,.4,1)",
            },
            {
              transform: `translate(${dx * 0.25}px,${dy * 0.25 - 21}px) rotate(${-tilt}deg) scale(1.14)`,
              opacity: 1,
              offset: 0.53,
              easing: "cubic-bezier(.54,0,.89,.5)",
            },
            {
              transform: flip
                ? "translateY(-4px) rotateY(90deg)"
                : "translateY(1px) scale(.8)",
              opacity: 1,
              offset: 0.82,
            },
            { transform: "translate(0,0) scale(.64)", opacity: 0 },
          ],
          { duration, delay, fill: "backwards" },
        );
        effects.push(flight);
        flight.onfinish = () => ghost.remove();
        const printed =
          tile !== undefined ||
          (rival && to.matches(".scmj-hidden-hand > span"))
            ? to.querySelector("svg")
            : null;
        if (printed)
          effects.push(
            (to.hasAttribute("data-fresh") ? to : printed).animate(
              [
                { opacity: 0 },
                {
                  opacity: 0,
                  offset: 0.78,
                  transform: flip ? "rotateY(-90deg)" : "none",
                },
                {
                  opacity: 1,
                  offset: 0.92,
                  transform: "translateY(2px) scale(1.04,.95)",
                },
                { opacity: 1, transform: "none" },
              ],
              { duration, delay, fill: "backwards" },
            ),
          );
      }
    }
    return () => {
      cancel();
      board.removeEventListener("pointerdown", update, true);
      board.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", update);
    };
  }, [
    snapshot.version,
    snapshot.playId,
    snapshot.room,
    snapshot.actor,
    rate,
    game,
  ]);
  return (
    <div className="scmj-motion" aria-hidden="true">
      <div className="scmj-travel" ref={ref} />
      {play && (
        <div
          className="scmj-show"
          data-action={play.type}
          data-motion-event={play.type === "win" ? "celebrate" : "card"}
          ref={mark}
        >
          <i />
          <div className="scmj-brush">
            <span>
              {play.name}
              {play.type === "discard" && play.verb}
            </span>
            <strong>
              {play.type !== "discard" && <b>{play.verb}</b>}
              {play.tile >= 0 ? tileName(play.tile) : ""}
            </strong>
            {play.source && <small>{play.source}</small>}
          </div>
          <div className="scmj-show-face">
            <MahjongTile tile={play.tile} />
          </div>
        </div>
      )}
    </div>
  );
}
