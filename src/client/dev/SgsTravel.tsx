import { useLayoutEffect, useRef, useState } from "react";
import { CardGuides } from "../../domain/card-guide";
import { cardName } from "../../domain/terms";
import type { SgsView } from "../../domain/types";
import { cardMoves } from "./sgs-travel";
import styles from "./SgsTable.module.css";

const cards = new CardGuides();
function center(box: DOMRect) {
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
}

function Aim({ table }: { table: Element }) {
  const svg = useRef<SVGSVGElement>(null);
  const [paths, setPaths] = useState<string[]>([]);
  useLayoutEffect(() => {
    const panel = table.querySelector(".sgs-public-panel");
    if (!panel) return;
    const update = () => {
      const layer = svg.current;
      if (!layer) return;
      const hand = panel.querySelector(".sgs-hand-card-selected");
      const target = panel.querySelectorAll(
        ".hero-surface.sgs-select .sgs-hero",
      );
      if (!hand || !target.length || panel.querySelector(".sgs-choice-area")) {
        setPaths((old) => (old.length ? [] : old));
        return;
      }
      const root = layer.getBoundingClientRect(),
        box = hand.getBoundingClientRect();
      const x = center(box).x - root.x,
        y = box.top - root.y - 3;
      const list = hand.parentElement!.getBoundingClientRect();
      if (center(box).x < list.left || center(box).x > list.right) {
        setPaths([]);
        return;
      }
      setPaths(
        Array.from(target, (hero) => {
          const b = hero.getBoundingClientRect();
          const cx = center(b).x - root.x,
            cy = center(b).y - root.y;
          const side =
            Math.abs(cx - x) > b.width * 1.5 && (root.width >= 920 || y < cy);
          const sign = Math.sign(cx - x);
          const tx = side ? cx - sign * (b.width / 2 + 5) : cx;
          const ty = side
            ? cy + b.height * 0.16
            : b.bottom -
              root.y +
              (table.querySelectorAll(".sgs-hero").length > 2 ? 34 : 5);
          const lift = Math.min(240, Math.max(58, (y - ty) * 0.76));
          const bx = side ? tx - sign * lift * 0.67 : tx;
          const by = side ? ty : ty + lift * 0.4;
          return `M${x} ${y} C${x} ${y - lift} ${bx} ${by} ${tx} ${ty}`;
        }),
      );
    };
    const observer = new MutationObserver(update);
    observer.observe(panel, {
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
      childList: true,
    });
    const size = new ResizeObserver(update);
    size.observe(panel);
    panel.addEventListener("scroll", update, true);
    panel.addEventListener("transitionend", update);
    update();
    return () => {
      observer.disconnect();
      size.disconnect();
      panel.removeEventListener("scroll", update, true);
      panel.removeEventListener("transitionend", update);
    };
  }, [table]);
  return (
    <svg ref={svg} className={styles.aim} aria-hidden="true">
      <defs>
        <marker
          id="sgs-target"
          viewBox="0 0 16 16"
          refX="14"
          refY="8"
          markerWidth="9"
          markerHeight="9"
          orient="auto"
        >
          <path d="M1 1 15 8 1 15 5 8Z" fill="currentColor" />
        </marker>
      </defs>
      {paths.map((path) => (
        <path key={path} d={path} markerEnd="url(#sgs-target)" />
      ))}
    </svg>
  );
}

function measure(table: Element) {
  const positions = new Map<number, DOMRect>();
  const hand = table
    .querySelector(".sgs-hand-panel .sgs-card-list")
    ?.getBoundingClientRect();
  for (const card of table.querySelectorAll<HTMLElement>(
    ".sgs-hand-card[data-guide-id], .sgs-play-history [data-source] .sgs-card-container[data-guide-id]",
  )) {
    const zone = card.closest("[data-source]");
    const box = (zone ?? card).getBoundingClientRect();
    if (!box.width) continue;
    if (
      !zone &&
      hand &&
      (center(box).x < hand.left || center(box).x > hand.right)
    )
      continue;
    // Sample the resting slot, independent of a card's current animation.
    positions.set(
      Number(card.dataset.guideId),
      zone ? new DOMRect(box.x, box.y, box.width, card.offsetHeight) : box,
    );
  }
  return positions;
}

type Sample = {
  view: SgsView;
  version: number;
  positions: Map<number, DOMRect>;
};

export function SgsTravel({
  table,
  view,
  version,
  actor,
  motion,
  rate = 1,
}: {
  table: Element;
  view: SgsView;
  version: number;
  actor: number;
  motion: boolean;
  rate?: number;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const prior = useRef<Sample>();
  const speed = Number.isFinite(rate) && rate > 0 ? rate : 1;
  useLayoutEffect(() => {
    const root = layer.current;
    if (!root) return;
    const effects: Animation[] = [];
    const marks = new Set<HTMLElement>();
    const mark = (node: HTMLElement | null | undefined, kind: string) => {
      if (!node) return;
      node.dataset.arrival = kind;
      marks.add(node);
    };
    const clear = () => {
      for (const el of marks) delete el.dataset.arrival;
      marks.clear();
    };

    let timer = 0;
    const stop = () => {
      effects.forEach((effect) => effect.cancel());
      root.replaceChildren();
    };
    const resize = () => {
      stop();
      if (prior.current) prior.current.positions = measure(table);
    };
    table.addEventListener("scroll", resize, true);
    window.addEventListener("resize", resize);
    table.addEventListener("pointerdown", stop, true);
    table.addEventListener("keydown", stop, true);
    // Let the history portal assign public origins before measuring a spread.
    const frame = requestAnimationFrame(() => {
      const last = prior.current;
      const positions = measure(table);
      prior.current = { version, view, positions };
      // First sight, a jump, or an old snapshot has nothing to replay.
      if (!last || last.version + 1 !== version) return;
      const animate =
        motion && table.getAttribute("data-game-motion") !== "reduced";
      const bounds = root.getBoundingClientRect();
      const hero = (seat: number) =>
        table.querySelector<HTMLElement>("#sgs-hero-" + seat + " .sgs-hero");
      const pile = (name: string) =>
        table.querySelector<HTMLElement>('[data-pile="' + name + '"]');
      const anchor = (el: HTMLElement | null | undefined) => {
        if (!el) return;
        const box = el.getBoundingClientRect();
        if (!box.width) return;
        return el.dataset.pile && box.height > 50
          ? new DOMRect(box.left, box.top, box.width, 56)
          : box;
      };
      let count = 0;
      for (const move of cardMoves(last.view, view, actor)) {
        let from: DOMRect | undefined, to: DOMRect | undefined;
        let face = "";
        if (move.kind === "collect") {
          const bin = pile("discard");
          from = last.positions.get(move.id);
          to = anchor(bin);
          mark(bin, "collect");
        } else {
          const source =
            move.from === undefined ? pile("deck") : hero(move.from);
          from = anchor(source);
          const seat = hero(move.seat);
          if (move.kind !== "receive" && move.from === actor)
            from = last.positions.get(move.id) ?? from;
          if (move.kind === "judge") {
            const row = seat?.nextElementSibling;
            // Judgement cards follow any chain and turn-status labels.
            const slot = row
              ?.querySelectorAll<HTMLElement>(":scope > div")
              .item(
                row.childElementCount -
                  view.playerJudge[move.seat].length +
                  move.index,
              );
            to = anchor(slot ?? seat);
            mark(slot, "judge");
            face = cardName(move.type);
          } else if (move.kind === "equip") {
            const slot = seat?.querySelectorAll<HTMLElement>(
              ".sgs-hero-equip > div",
            )[move.index];
            to = anchor(slot ?? seat);
            mark(slot, "equip");
            face = cardName(move.type);
          } else {
            const hand =
              move.id === undefined
                ? undefined
                : table.querySelector<HTMLElement>(
                    '.sgs-hand-card[data-guide-id="' + move.id + '"]',
                  );
            to = move.id === undefined ? undefined : positions.get(move.id);
            if (animate && to && hand && count < 6) {
              effects.push(
                hand.animate(
                  [
                    { opacity: 0.12 },
                    { opacity: 0.18, offset: 0.72 },
                    { opacity: 1 },
                  ],
                  {
                    duration: 450 / speed,
                    delay: (count * 54) / speed,
                    fill: "backwards",
                  },
                ),
              );
            }
            mark(
              to ? hand : seat?.querySelector(".mt-auto > .border"),
              "receive",
            );
            to ??= anchor(seat);
          }
        }
        if (!animate || !from || !to || count >= 6) continue;
        const start = center(from),
          end = center(to);
        const dx = end.x - start.x,
          dy = end.y - start.y;
        const slip = document.createElement("span");
        slip.dataset.travel = move.kind;
        if (move.kind === "collect")
          slip.dataset.cardType = String(cards.typeOf(move.id));
        slip.textContent = face;
        slip.style.left = start.x - bounds.x + "px";
        slip.style.top = start.y - bounds.y + "px";
        root.append(slip);
        const tilt = dx > 0 ? 9 : -9;
        const height = Math.min(
          82,
          Math.max(22, start.y - bounds.y - 62),
          Math.abs(dx) * 0.15 + 35,
        );
        const collect = move.kind === "collect";
        const effect = slip.animate(
          [
            {
              transform: `translate(0,0) rotate(${tilt}deg) scale(${collect ? 1 : 0.63})`,
              opacity: 0.98,
              easing: "cubic-bezier(.22,.68,.5,1)",
            },
            {
              transform: `translate(${dx * 0.52}px,${dy * 0.52 - height}px) rotate(${-tilt}deg) scale(1.03)`,
              opacity: 1,
              offset: collect ? 0.32 : 0.44,
              easing: "cubic-bezier(.54,0,.9,.43)",
            },
            {
              transform: `translate(${dx}px,${dy + 2}px) rotate(${collect ? 7 : 0}deg) scale(${collect ? ".58" : ".84,.72"})`,
              opacity: 0.94,
              offset: 0.79,
              easing: "ease-out",
            },
            {
              transform: `translate(${dx}px,${dy}px) rotate(${collect ? 7 : 0}deg) scale(${collect ? 0.55 : 0.74})`,
              opacity: 0,
            },
          ],
          {
            duration: (collect ? 350 : 440) / speed,
            delay: (count++ * 54) / speed,
            fill: "backwards",
          },
        );
        effects.push(effect);
        effect.onfinish = () => slip.remove();
      }
      timer = window.setTimeout(clear, 1450 / speed);
    });
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      clear();
      stop();
      table.removeEventListener("scroll", resize, true);
      window.removeEventListener("resize", resize);
      table.removeEventListener("pointerdown", stop, true);
      table.removeEventListener("keydown", stop, true);
    };
  }, [actor, table, version, view, motion, speed]);
  return (
    <>
      {actor >= 0 && <Aim table={table} />}
      <div ref={layer} className={styles.travel} aria-hidden="true" />
    </>
  );
}
