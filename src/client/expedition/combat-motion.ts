import type { GameMotionEvent } from "../game-motion-events";
import { effectGesture } from "../motion/effect-gesture";
import type { TableSample } from "../motion/table-sample";

type Effect = Extract<GameMotionEvent, { type: "effect" }>;
interface Stage {
  enhanced: boolean;
  unit: (selector: string) => Element | undefined;
  previous: (selector: string) => TableSample | undefined;
  animate: (
    node: Element,
    frames: Keyframe[],
    ms: number,
    delay: number,
    easing: string,
  ) => Animation;
  shell: (bounds: DOMRect) => HTMLElement;
  release: (node: HTMLElement) => void;
}

const center = (box: DOMRect) => ({
  x: box.x + box.width / 2,
  y: box.y + box.height / 2,
});
type Point = ReturnType<typeof center>;
const rect = (p: Point, w: number, h = w) =>
  new DOMRect(p.x - w / 2, p.y - h / 2, w, h);
const translate = (x: number, y: number) => `translate(${x}px,${y}px)`;

// One action can spend HP, strike multiple targets and grant block. Keep
// all destinations, but only play one wind-up and one flight per pair.
export function combatCues(events: GameMotionEvent[]) {
  const groups = new Map<string, Effect[]>();
  for (const event of events) {
    if (event.type !== "effect") continue;
    const group = groups.get(event.source) ?? [];
    group.push(event);
    groups.set(event.source, group);
  }
  return Array.from(groups, ([source, effects], index) => {
    const primary =
      effects.find(
        (e) => e.source !== e.target && (e.kind === "damage" || e.absorbed),
      ) ??
      effects.find((e) => e.source !== e.target) ??
      effects[0];
    return {
      source,
      primary,
      effects,
      card: effects.find((e) => e.card)?.card,
      delay: Math.min(index, 4) * 105,
    };
  });
}

// Only animate live actors for the duration of the action. Persisting WAAPI
// fill states here would suppress hover, idle or the next player's cast.
function gesture(
  stage: Stage,
  node: Element,
  frames: Keyframe[],
  ms: number,
  delay: number,
) {
  const animation = stage.animate(node, frames, ms, delay, "linear");
  animation.effect?.updateTiming({ fill: "none" });
}

function cast(
  stage: Stage,
  actor: Element,
  kind: Effect["kind"],
  dx: number,
  dash: number,
  ms: number,
  delay: number,
) {
  // Move only the artwork. Keep hit areas and team / health labels anchored.
  const enemy = actor.closest("[data-ink-battle] .exp-enemy");
  const frames =
    enemy && kind === "damage"
      ? [
          { transform: "none" },
          {
            transform: "translateX(13px) rotate(6deg)",
            offset: 0.23,
            easing: "cubic-bezier(.8,0,.85,.6)",
          },
          {
            transform: "translateX(-32px) rotate(-7deg)",
            offset: 0.34,
            filter: "brightness(1.45)",
          },
          {
            transform: "translateX(-27px) rotate(-5deg)",
            offset: 0.48,
            easing: "cubic-bezier(.15,.76,.18,1)",
          },
          { transform: "none" },
        ]
      : dash
        ? [
            { transform: "none" },
            { transform: "translateX(-9px) rotate(-5deg)", offset: 0.22 },
            {
              transform: "translateX(-9px) rotate(-5deg)",
              offset: 0.3,
              easing: "cubic-bezier(.42,0,.83,.65)",
            },
            { transform: translate(dash, -2), offset: 0.58 },
            {
              transform: translate(dash, -2),
              offset: 0.71,
              easing: "cubic-bezier(.2,.6,.3,1)",
            },
            { transform: "none" },
          ]
        : effectGesture(kind, dx);
  gesture(stage, actor, frames, ms, delay);
  const idle = actor.querySelector("img.exp-profession-art");
  const ready = actor.querySelector<HTMLImageElement>('[data-pose="ready"]');
  const act = actor.querySelector<HTMLImageElement>('[data-pose="act"]');
  if (!idle || !ready?.naturalWidth || !act?.naturalWidth) return;
  // Sprite changes are discrete. Hold the last action frame for hit stop.
  const swap = (node: Element, values: number[]) =>
    gesture(
      stage,
      node,
      [0, 0.05, 0.28, 0.73, 1].map((offset, i) => ({
        offset,
        opacity: values[i],
        easing: "steps(1, end)",
      })),
      ms,
      delay,
    );
  swap(idle, [1, 0, 0, 1, 1]);
  swap(ready, [0, 1, 0, 0, 0]);
  swap(act, [0, 0, 1, 0, 0]);
}

function transient(
  stage: Stage,
  bounds: DOMRect,
  role: string,
  frames: Keyframe[],
  ms: number,
  delay: number,
) {
  const node = stage.shell(bounds);
  node.dataset.motionEvent = "effect";
  node.dataset.combat = role;
  stage.animate(node, frames, ms, delay, "linear").finished.then(
    () => stage.release(node),
    () => {},
  );
  return node;
}

function playCard(
  stage: Stage,
  card: TableSample,
  origin: Point,
  ms: number,
  delay: number,
) {
  const art = card.copy.querySelector<HTMLImageElement>(".exp-card-art img");
  const stamp = card.copy.querySelector(".exp-card-art svg");
  if (!art && !stamp) return;
  const start = center(card.bounds),
    x = origin.x - start.x,
    y = origin.y - start.y;
  const icon = transient(
    stage,
    rect(start, 76, 34),
    "card",
    [
      { opacity: 0, transform: "translateY(4px) scale(.85)" },
      { opacity: 1, transform: "translateY(-18px) scale(1.12)", offset: 0.24 },
      {
        opacity: 0.92,
        transform: translate(0.8 * x, 0.75 * y) + " scale(.76)",
        offset: 0.84,
      },
      { opacity: 0, transform: translate(x, y) + " scale(.2)" },
    ],
    ms,
    delay,
  );
  if (art) icon.style.backgroundImage = `url("${art.src}")`;
  else if (stamp) {
    icon.style.background = "rgb(255 240 205)";
    icon.style.color =
      card.copy.getAttribute("data-card-type") === "attack"
        ? "rgb(148 60 41)"
        : "rgb(34 97 91)";
    icon.append(stamp.cloneNode(true));
  }
}

const palette: Record<string, string> = {
  guard: "#ffad41",
  ranger: "#b7f75e",
  alchemist: "#91ef58",
  machinist: "#ff8227",
  astrologer: "#bb8bff",
  priestess: "#ffe588",
  walker: "#42fadc",
  blade: "#ff4363",
  dicemancer: "#e386ff",
};

function projectile(
  stage: Stage,
  start: Point,
  end: Point,
  style: string,
  color: string,
  ms: number,
  delay: number,
) {
  const dx = end.x - start.x,
    dy = end.y - start.y;
  const length = Math.min(Math.hypot(dx, dy) * 0.45, stage.enhanced ? 118 : 78);
  const trail = transient(
    stage,
    rect(start, length, 24),
    "flight",
    [
      { transform: "scale(.15)", opacity: 0 },
      { transform: translate(dx * 0.15, dy * 0.15), opacity: 1, offset: 0.24 },
      { transform: translate(dx * 0.93, dy * 0.93), opacity: 1, offset: 0.95 },
      { transform: translate(dx, dy) + " scale(.5)", opacity: 0 },
    ],
    ms,
    delay,
  );
  trail.style.color = color;
  const shaft = document.createElement("span");
  shaft.dataset.trail = style;
  shaft.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
  trail.append(shaft);
}

const marks = {
  damage:
    "M5 91L38 52L20 38L43 43L76 9L60 40L94 18L66 51L86 73L58 60L43 85L44 64Z",
  block:
    "M50 6L87 18V45Q87 77 50 95Q13 77 13 45V18ZM50 18L24 26V45Q24 68 50 82Q76 68 76 45V26Z",
  heal: "M40 17H60V40H83V60H60V83H40V60H17V40H40Z",
  status: "M50 4L61 39L94 50L61 61L50 96L39 61L6 50L39 39Z",
};

function impact(
  stage: Stage,
  target: Element,
  event: Effect,
  direction: number,
  delay: number,
  line: number,
) {
  const bounds = target.getBoundingClientRect(),
    point = center(bounds);
  const unit = target.closest<HTMLElement>(
    "[data-ink-battle] [data-exp-target]",
  );
  const fatal = unit?.matches(".is-defeated,.is-downed");
  const heavy = unit && event.kind === "damage" && (fatal || event.amount >= 9);
  const size = Math.min(heavy ? 136 : 100, Math.max(40, bounds.height));
  const { kind, amount } = event;
  if (unit && kind === "damage") {
    const sign = direction || 1;
    const push = sign * (heavy ? 24 : 13);
    const sprite =
      target.querySelector(".exp-poses,.exp-profession-art") ?? target;
    gesture(
      stage,
      sprite,
      [
        { transform: "none", filter: "brightness(1)" },
        {
          transform: translate(push, -5) + " rotate(" + sign * 7 + "deg)",
          filter: "brightness(3.4) saturate(.3)",
          offset: 0.09,
        },
        {
          transform: translate(push, -5) + " rotate(" + sign * 7 + "deg)",
          filter: "brightness(1.7)",
          offset: heavy ? 0.3 : 0.18,
          easing: "cubic-bezier(.13,.9,.35,1.3)",
        },
        {
          transform: translate(-push * 0.18, 0),
          filter: "brightness(1)",
          offset: 0.72,
        },
        { transform: "none" },
      ],
      heavy ? 345 : 245,
      delay,
    );
    if (fatal) {
      const fall = stage.animate(
        unit,
        [
          { opacity: 1, filter: "none", transform: "none" },
          {
            opacity: 1,
            filter: "brightness(2)",
            transform: "translateY(-5px)",
            offset: 0.23,
          },
          { opacity: 0.24, filter: "grayscale(1)", transform: "none" },
        ],
        370,
        delay,
        "ease-in",
      );
      fall.effect?.updateTiming({ fill: "backwards" });
    }
    if (stage.enhanced) {
      const slash = transient(
        stage,
        rect(point, size * 1.55),
        "cut",
        [
          { opacity: 0, transform: "rotate(-58deg) scale(.4)" },
          { opacity: 1, transform: "rotate(-16deg) scale(1)", offset: 0.26 },
          {
            opacity: 0.94,
            transform: "rotate(3deg) scale(1.04)",
            offset: 0.42,
          },
          { opacity: 0, transform: "rotate(30deg) scale(1.16)" },
        ],
        heavy ? 290 : 215,
        Math.max(0, delay - 42),
      );
      slash.style.scale = sign < 0 ? "-1 1" : "1";
      const ring = transient(
        stage,
        rect(point, size),
        "pulse",
        [
          { opacity: 0, transform: "scale(.15)" },
          { opacity: 0.95, transform: "scale(.55)", offset: 0.16 },
          { opacity: 0, transform: heavy ? "scale(1.55)" : "scale(1.1)" },
        ],
        heavy ? 350 : 225,
        delay,
      );
      ring.dataset.effect = kind;
    }
  } else if (unit && event.absorbed) {
    gesture(
      stage,
      target,
      [
        { transform: "none" },
        {
          transform: translate(direction * 5, 0),
          filter: "brightness(1.7)",
          offset: 0.15,
        },
        { transform: "none" },
      ],
      185,
      delay,
    );
  } else if (kind === "damage" && direction) {
    const push = direction * Math.min(12, size * 0.16);
    gesture(
      stage,
      target,
      [
        { transform: "none" },
        {
          transform: translate(push, -3) + ` rotate(${direction * 6}deg)`,
          filter: "brightness(2.3)",
          offset: 0.14,
        },
        {
          transform: translate(push, -3),
          filter: "brightness(1.45)",
          offset: 0.29,
        },
        {
          transform: translate(-push * 0.21, 0),
          filter: "brightness(1)",
          offset: 0.63,
        },
        { transform: "none" },
      ],
      260,
      delay,
    );
  }
  const burst = transient(
    stage,
    rect(point, size),
    "burst",
    [
      { transform: "scale(.35)", opacity: 0 },
      { transform: "scale(1.08)", opacity: 1, offset: 0.16 },
      { transform: "scale(1)", opacity: 0.9, offset: 0.41 },
      {
        transform: kind === "heal" ? "translateY(-25%)" : "scale(1.28)",
        opacity: 0,
      },
    ],
    kind === "damage" ? 230 : 410,
    delay,
  );
  burst.dataset.effect = kind;
  if (unit) burst.dataset.duel = heavy ? "heavy" : kind;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  const mark = document.createElementNS(ns, "path");
  mark.setAttribute("d", marks[kind]);
  mark.setAttribute("fill-rule", "evenodd");
  svg.append(mark);
  burst.append(svg);
  if (stage.enhanced) {
    for (let i = 0; i < 7; i++) {
      const angle = (2 * Math.PI * i) / 7,
        r = size * (0.45 + (i % 3) * 0.14);
      const spark = document.createElement("i");
      burst.append(spark);
      gesture(
        stage,
        spark,
        [
          { transform: "scale(.45)" },
          {
            transform:
              translate(Math.cos(angle) * r, Math.sin(angle) * r) +
              ` rotate(${i * 50}deg)`,
          },
        ],
        230,
        delay,
      );
    }
  }
  if (!amount) return;
  const text = transient(
    stage,
    rect(
      {
        x: point.x + (line ? (line % 2 ? -1 : 1) * size * 0.57 : 0),
        y: point.y - size * 0.32 + (line ? size * 0.38 : 0),
      },
      80,
      30,
    ),
    "value",
    [
      { transform: "scale(.45)", opacity: 0 },
      { transform: "translateY(-6px) scale(1.2)", opacity: 1, offset: 0.14 },
      { transform: "translateY(-10px)", opacity: 1, offset: 0.28 },
      { transform: "translateY(-16px)", opacity: 1, offset: 0.68 },
      { transform: "translateY(-27px) scale(.9)", opacity: 0 },
    ],
    690,
    delay,
  );
  text.dataset.effect = kind;
  if (unit) text.dataset.duel = heavy ? "heavy" : kind;
  text.textContent =
    (event.absorbed
      ? "挡"
      : { damage: "−", heal: "+", block: "盾+", status: "✦" }[kind]) + amount;
}

export function playCombatEffects(events: GameMotionEvent[], stage: Stage) {
  const lanes = new Map<string, number>();
  const figure = (key: string) =>
    stage.unit(key)?.querySelector("[data-motion-figure]");
  const ms = stage.enhanced ? 680 : 560;
  for (const { source, primary, effects, card, delay } of combatCues(events)) {
    const actor = figure(source),
      aim = figure(primary.target);
    if (!actor || !aim) continue;
    const origin = center(actor.getBoundingClientRect());
    const dx = center(aim.getBoundingClientRect()).x - origin.x;
    const style =
      actor.querySelector<HTMLElement>("[data-profession]")?.dataset
        .profession ?? "enemy";
    const board = actor.closest<HTMLElement>("[data-ink-battle]");
    const hand = card && stage.previous(card);
    if (hand) playCard(stage, hand, origin, ms * 0.31, delay);
    const melee = style === "guard" || style === "blade";
    const reach = Math.max(0, dx - actor.getBoundingClientRect().height * 0.94);
    const dash =
      melee &&
      (primary.kind === "damage" || primary.absorbed) &&
      actor.closest(".exp-hero:only-child") &&
      (aim.closest(".exp-enemy:only-child") ||
        (board &&
          aim.closest(".exp-enemy:first-child") &&
          new Set(
            effects.filter((e) => e.target !== source).map((e) => e.target),
          ).size === 1))
        ? reach *
          ((actor as HTMLElement).offsetWidth /
            actor.getBoundingClientRect().width)
        : 0;
    if (card || source !== primary.target)
      cast(
        stage,
        actor,
        primary.absorbed ? "damage" : primary.kind,
        dx,
        dash,
        ms,
        delay,
      );
    const sigil =
      board && style === "enemy"
        ? getComputedStyle(actor).getPropertyValue("--sigil").trim()
        : "";
    if (stage.enhanced && sigil && primary.target !== source) {
      const seal = transient(
        stage,
        rect(origin, Math.min(165, actor.getBoundingClientRect().height)),
        "charge",
        [
          { opacity: 0, transform: "scale(1.32) rotate(-65deg)" },
          { opacity: 0.96, transform: "scale(.88) rotate(0deg)", offset: 0.6 },
          { opacity: 0, transform: "scale(.23) rotate(20deg)" },
        ],
        ms * 0.36,
        delay,
      );
      seal.style.color = sigil;
    }
    const sent = new Set<string>();
    for (const event of effects) {
      const target = figure(event.target);
      if (!target) continue;
      const dest = center(target.getBoundingClientRect());
      const direction = Math.sign(dest.x - origin.x);
      const remote = event.target !== source;
      if (remote && !dash && !sent.has(event.target)) {
        sent.add(event.target);
        const attack = event.kind === "damage" || event.absorbed;
        const tone = attack
          ? sigil || palette[style] || "#ff7148"
          : event.kind === "heal"
            ? "#65ffab"
            : event.kind === "block"
              ? "#74dfff"
              : "#d0a6ff";
        projectile(
          stage,
          { x: origin.x + direction * 18, y: origin.y },
          dest,
          attack
            ? sigil
              ? (board?.dataset.biome ?? style)
              : style
            : event.kind,
          tone,
          ms * 0.29,
          delay + ms * 0.32,
        );
      }
      const line = lanes.get(event.target) ?? 0;
      lanes.set(event.target, line + 1);
      const contact = remote
        ? ms * 0.6
        : card || source !== primary.target
          ? ms * 0.39
          : 0;
      if (remote && event.kind === "damage") {
        const bar = target
          .closest("[data-exp-target]")
          ?.querySelector<HTMLElement>(".exp-health > div > span");
        const oldWidth = stage
          .previous(event.target)
          ?.copy.querySelector<HTMLElement>(".exp-health > div > span")
          ?.style.width;
        if (bar && oldWidth) {
          const drop = stage.animate(
            bar,
            [{ width: oldWidth }, { width: bar.style.width }],
            200,
            delay + contact,
            "ease-out",
          );
          drop.effect?.updateTiming({ fill: "backwards" });
        }
      }
      impact(
        stage,
        target,
        event,
        direction,
        delay + contact + (line % 3) * 34,
        line % 3,
      );
    }
  }
}
