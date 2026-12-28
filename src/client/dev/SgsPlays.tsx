import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { SgsView } from "../../domain/types";
import { CardGuides } from "../../domain/card-guide";
import { cardName, heroName } from "../../domain/terms";
import { useMotion } from "../use-motion";
import { latestDiscard, publicOrigins, type Origin } from "./sgs-plays";
import { SgsTravel } from "./SgsTravel";
import { SgsImpact, type Stroke } from "./SgsImpact";
import { isDuel, narrate, promptFor, replyFor } from "./sgs-narration";
import styles from "./SgsTable.module.css";

const cards = new CardGuides();

function launch(card: HTMLElement, hero: HTMLElement, rate: number) {
  const a = hero.getBoundingClientRect(),
    b = card.getBoundingClientRect();
  const dx = a.x + a.width / 2 - b.x - b.width / 2;
  const dy = a.y + a.height / 2 - b.y - b.height / 2;
  const tilt = dx < 0 ? -13 : 13;
  const rise = Math.min(Math.hypot(dx, dy) * 0.23, 80);
  return card.animate(
    [
      {
        transform: `translate(${dx}px,${dy}px) rotate(${tilt}deg) scale(.55)`,
        easing: "ease-out",
      },
      {
        transform: `translate(${dx * 0.96}px,${dy * 0.96}px) rotate(${tilt * 1.7}deg) scale(.79)`,
        offset: 0.18,
        easing: "cubic-bezier(.56,0,.85,.48)",
      },
      {
        transform: `translate(${dx * 0.46}px,${dy * 0.46 - rise}px) rotate(${-tilt * 0.68}deg) scale(1.19)`,
        offset: 0.46,
        filter: "drop-shadow(0 21px 8px #250e0888)",
      },
      {
        transform: "translateY(4px) scale(1.08,.91)",
        offset: 0.61,
        filter: "drop-shadow(0 2px 1px #28130e88)",
      },
      {
        transform: "translateY(4px) scale(1.08,.91)",
        offset: 0.68,
        easing: "ease-out",
      },
      { transform: "translateY(-4px) scale(.98,1.03)", offset: 0.82 },
      { transform: "none" },
    ],
    { duration: 484 / rate },
  );
}

export function SgsPlays({
  root,
  actor,
  version,
  view,
  response,
  onlyPass,
  skill,
  active = true,
  rate = 1,
  modeLabel = "",
}: {
  actor: number;
  version: number;
  response: string;
  onlyPass: boolean;
  skill?: string;
  active?: boolean;
  rate?: number;
  modeLabel?: string;
  root: RefObject<HTMLElement>;
  view: SgsView;
}) {
  const motion = useMotion(true);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [story, setStory] = useState("");
  const pile = useRef<{ ids: number[]; top?: number }>({ ids: [] });
  const [top, setTop] = useState<number>();
  const healingCost = useRef<number>();
  const duel = useRef<{ card: number; responder: number; blood: number }>();
  const previous = useRef(new Map<number, Origin>());
  const lastVersion = useRef<number>();
  const lastResponse = useRef(response);
  const discarded = useRef(new Set<number>());
  const [table, setTable] = useState<Element | null>(null);
  const [replyAnchor, setReplyAnchor] = useState<Element | null>(null);
  const speed = Number.isFinite(rate) && rate > 0 ? rate : 1;
  const reply = actor >= 0 ? replyFor(view, actor, onlyPass) : undefined;
  // Retain the original renderer and its button handlers. Replace only
  // familiar one-line prompts; skill instructions must pass through intact.
  useLayoutEffect(() => {
    // Spectators have no private response or hand hint to offer.
    if (actor < 0) {
      setReplyAnchor(null);
      return;
    }
    const panel = table?.querySelector(".sgs-hand-panel > .flex-grow");
    if (!panel || !table) return;
    const decision = replyFor(view, actor, onlyPass);
    const row = panel.querySelector(":scope > .h-10");
    const clearButtons = () => {
      for (const button of panel.querySelectorAll<HTMLElement>(
        "[data-reply-action]",
      )) {
        button.removeAttribute("aria-label");
        delete button.dataset.replyAction;
      }
    };
    const update = () => {
      let answering = false;
      let confirming = false;
      const target = table.querySelector<HTMLElement>(
        ".hero-surface.sgs-select",
      );
      const selection = target?.dataset.guideId;
      for (const label of panel.querySelectorAll<HTMLElement>(
        ":scope > .text-center:not(.h-10)",
      )) {
        const original = label.textContent?.trim() ?? "";
        if (decision && view.dcdPlayerId === actor && original === "使用该牌") {
          confirming = true;
          answering = true;
          continue;
        }
        // Pass through skill-specific instructions.
        if (
          decision &&
          /^(你|玩家\d+)出[杀闪桃]\uFE0F?(或不出|还是不出)/.test(original)
        ) {
          answering = true;
          continue;
        }
        const copy = promptFor(
          label.textContent?.trim() ?? "",
          view.hero.map(heroName),
          selection ? heroName(Number(selection)) : undefined,
        );
        if (copy) label.dataset.prompt = copy;
        else delete label.dataset.prompt;
      }
      setReplyAnchor(answering ? row : null);
      clearButtons();
      if (decision && answering && view.dcdPlayerId === actor) {
        for (const button of row?.querySelectorAll<HTMLButtonElement>(
          "button",
        ) ?? []) {
          const original = button.textContent?.trim();
          const replacement =
            original === "取消"
              ? confirming
                ? "收回"
                : decision.decline
              : original === "确定"
                ? decision.accept
                : "";
          if (!replacement || button.hasAttribute("aria-label")) continue;
          button.dataset.replyAction = replacement;
          button.setAttribute("aria-label", replacement);
        }
      }
    };
    const observer = new MutationObserver(update);
    observer.observe(table, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["class"],
    });
    update();
    return () => {
      observer.disconnect();
      clearButtons();
      for (const el of panel.querySelectorAll<HTMLElement>("[data-prompt]"))
        delete el.dataset.prompt;
    };
  }, [table, view, actor, onlyPass]);
  useLayoutEffect(() => {
    // The root may already be the game area, or sit just above it.
    const area = (root.current?.closest('.original-game[data-game="sgs"]') ??
      root.current?.parentElement?.querySelector(
        '.original-game[data-game="sgs"]',
      )) as HTMLElement | null;
    if (!area) return;
    setTable(area);
    if (
      lastVersion.current !== version &&
      lastVersion.current !== version - 1
    ) {
      pile.current = { ids: [] };
      duel.current = undefined;
      healingCost.current = undefined;
      discarded.current.clear();
    }
    pile.current = latestDiscard(view, pile.current);
    setTop(pile.current.top);
    // Only a contiguous version bump on this mount is a real new play.
    const before = lastVersion.current;
    const incremental = before !== undefined && version === before + 1;
    // Public origins must not leak a previous step into a jump.
    const origins = publicOrigins(
      view,
      incremental || version === before
        ? previous.current
        : new Map<number, Origin>(),
    );
    const mode = area.getAttribute("data-game-motion");
    const playback = active && motion && mode !== "reduced" && incremental;
    if (!playback) setStrokes([]);
    const animations: Animation[] = [];
    // The upstream card sets its own transition in a layout effect (twice
    // under StrictMode). Measure the final positions after all effects.
    let disposed = false;

    queueMicrotask(() => {
      if (disposed) return;
      const zones = area.querySelectorAll<HTMLElement>(
        '.sgs-play-history [data-motion-zone="sgs.public-card"]',
      );
      if (incremental) {
        discarded.current.clear();
        if (lastResponse.current === "discard") {
          for (const card of view.showCards) {
            if (card.isTemp && origins.has(card.cardId))
              discarded.current.add(card.cardId);
          }
        }
      }
      const name = (seat: number) => heroName(view.hero[seat]);
      if (
        healingCost.current !== undefined &&
        !origins.has(healingCost.current)
      )
        healingCost.current = undefined;
      if (duel.current && !origins.has(duel.current.card))
        duel.current = undefined;
      let line = "";
      const seen = new Set<number>();
      const nextStrokes: Stroke[] = [];
      const displayed = view.showCards.filter((card) => card.cardId <= 200);
      for (const [index, zone] of zones.entries()) {
        // Draws can accompany a public card. Once in hand they must not
        // leave an invisible gap beside it (or an extra card in reduced mode).
        if (displayed[index]?.toPlayerPos) {
          zone.dataset.transfer = "true";
          continue;
        }
        const card = zone.querySelector<HTMLElement>(
          ".sgs-card-container[data-guide-id]",
        );
        if (!card) continue;
        const id = Number(card.dataset.guideId);
        const origin = origins.get(id);
        if (!origin) continue;
        const { seat } = origin;
        const counter =
          isDuel(view) &&
          displayed[index]?.isTemp === 1 &&
          displayed[index]?.realType === 0 &&
          view.dcdPlayerId !== seat;
        const targets = counter ? [view.dcdPlayerId] : origin.targets;
        const target =
          targets.length === 1
            ? name(targets[0])
            : targets.length > 1
              ? `${targets.length}人`
              : "";
        zone.dataset.source = name(seat);
        zone.dataset.destination = target;
        const label =
          target && origins.size === 1
            ? name(seat) + " → " + target
            : name(seat);
        zone.dataset.caption = label;
        const discard = discarded.current.has(id);
        const real = displayed[index]?.realType;
        const type =
          typeof real === "number" && real >= 0
            ? real
            : Number(card.dataset.cardType);
        if (seat === actor && skill === "青囊" && !previous.current.has(id))
          healingCost.current = id;
        const ability = healingCost.current === id;
        line = discard
          ? name(seat) + "弃置了" + discarded.current.size + "张手牌"
          : ability
            ? name(seat) + "施展青囊，弃一张手牌为人疗伤"
            : counter
              ? name(seat) + "出杀，反攻" + target
              : narrate(name(seat), type, target);
        // A resolved duel leaves the original card face up for one more beat.
        // Report only a verified loss of health, never an assumed hit.
        if (!discard && type === 11) {
          const responder = view.dcdPlayerId;
          if (isDuel(view)) {
            duel.current = {
              card: id,
              responder,
              blood: view.playerBlood[responder],
            };
          } else if (duel.current?.card === id) {
            const { responder: last, blood } = duel.current;
            const lost = blood - view.playerBlood[last];
            line =
              lost > 0
                ? name(last) + "决斗失利，失去" + lost + "点体力"
                : "决斗已罢";
          }
        }
        zone.setAttribute("aria-label", line);
        // Only face-up plays land in the centre. SgsTravel handles transfers.
        zone.style.transition = "none";
        zone.getAnimations().forEach((animation) => animation.cancel());
        const hero = area.querySelector<HTMLElement>("#sgs-hero-" + seat);
        if (!hero || !playback || previous.current.has(id)) continue;
        animations.push(launch(card, hero, speed));
        if (!discard && !seen.has(seat)) {
          seen.add(seat);
          const guard = type === 3 || type === 6;
          const seats = guard ? [seat] : targets;
          const kind: Stroke["kind"] = counter
            ? "riposte"
            : guard
              ? "guard"
              : type === 11
                ? "duel"
                : type === 1
                  ? "thunder"
                  : type === 2 || type === 12
                    ? "flame"
                    : type === 0
                      ? "attack"
                      : "trick";
          if (!ability && seats.length) {
            const source = hero.getBoundingClientRect();
            const effects = seats.flatMap((to) => {
              const goal = area.querySelector<HTMLElement>("#sgs-hero-" + to);
              return goal
                ? [
                    {
                      key: version,
                      source,
                      target: goal.getBoundingClientRect(),
                      kind,
                    },
                  ]
                : [];
            });
            nextStrokes.push(...effects);
          }

          animations.push(
            hero.animate(
              [
                { outline: "2px solid #ffdf93", filter: "brightness(1.12)" },
                {
                  outline: "4px solid #ffcf69",
                  outlineOffset: "3px",
                  filter: "brightness(1.22)",
                  offset: 0.24,
                },
                {
                  outline: "1px solid transparent",
                  outlineOffset: "7px",
                  filter: "none",
                },
              ],
              { duration: 740 / speed },
            ),
          );
        }
      }
      setStory(line);
      if (nextStrokes.length) setStrokes(nextStrokes);
      previous.current = origins;
      lastVersion.current = version;
      lastResponse.current = response;
    });
    return () => {
      disposed = true;
      animations.forEach((a) => a.cancel());
    };
  }, [view, root, motion, version, actor, skill, active, speed, response]);
  if (!table) return null;
  const type = top === undefined ? null : cards.typeOf(top);
  const history = table.querySelector(".sgs-play-history");
  return createPortal(
    <>
      {actor >= 0 && replyAnchor && reply
        ? createPortal(
            <span className={styles.hint} data-response-copy="" role="status">
              {reply.text.split("，").map((clause, index) => (
                <span key={index}>
                  {clause}
                  {index === 0 && reply.text.includes("，") ? "，" : ""}
                </span>
              ))}
            </span>,
            replyAnchor,
          )
        : null}
      {motion &&
        strokes.map((stroke, index) => (
          <SgsImpact
            table={table}
            key={stroke.key + "-" + index}
            stroke={stroke}
          />
        ))}
      {history &&
        story &&
        createPortal(
          <div className={styles.story} data-battle="" role="status">
            {story}
          </div>,
          history,
        )}
      <SgsTravel
        table={table}
        view={view}
        actor={actor}
        version={version}
        motion={motion && active}
        rate={rate}
      />
      <div className={styles.piles} data-response={response}>
        {modeLabel ? <span>{modeLabel}</span> : null}
        <span className={styles.stack} data-pile="deck">
          摸牌堆 <b>{view.drawCards.length}</b>
        </span>
        <span
          className={styles.stack}
          data-pile="discard"
          data-empty={view.playedCards.length === 0}
          data-card-type={type ?? undefined}
          aria-label={
            type === null
              ? undefined
              : "弃牌堆" +
                view.playedCards.length +
                "张，最近一张" +
                cardName(type)
          }
        >
          弃牌堆 <b>{view.playedCards.length}</b>
        </span>
      </div>
    </>,
    table,
  );
}
