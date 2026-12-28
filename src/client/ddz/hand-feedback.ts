import { ddzCombo } from "../ddz-table-meta";
import { ddzCardRank } from "./hand-layout";

const face = (rank: number) =>
  ({ 11: "J", 12: "Q", 13: "K", 14: "A", 15: "2", 53: "小王", 54: "大王" })[
    rank
  ] ?? String(rank);
const rankOf = (card: HTMLElement) => ddzCardRank(Number(card.id));
const chosen = (card: HTMLElement) =>
  card.style.filter.includes("brightness(0.8");

// The upstream hand owns selection. Read its card state and play-button verdict
// after each render, without moving hit targets or maintaining a second hand.
export function bindHandFeedback(hand: HTMLElement) {
  const strip = document.createElement("div");
  strip.className = "ddz-hand-feedback";
  const detail = document.createElement("span");
  detail.setAttribute("role", "status");
  const clear = document.createElement("button");
  clear.type = "button";
  clear.textContent = "清空选择";
  clear.title = "取消已选手牌（Esc）";
  strip.append(detail, clear);
  hand.append(strip);
  let pointed: HTMLElement | null = null;
  const cards = () =>
    Array.from(hand.querySelectorAll<HTMLElement>(".ddz-my-poker[id]"));
  const update = () => {
    const all = cards();
    const picked = all.filter(chosen);
    const rank = pointed && hand.contains(pointed) ? rankOf(pointed) : 0;
    let count = 0;
    for (const card of all) {
      const matches = rank !== 0 && rankOf(card) === rank;
      if (matches) count++;
      card.toggleAttribute("data-same-rank", matches);
      const pressed = String(chosen(card));
      if (card.getAttribute("aria-pressed") !== pressed)
        card.setAttribute("aria-pressed", pressed);
      const suit = ["方块", "梅花", "红桃", "黑桃"][
        Math.floor((Number(card.id) - 1) / 13)
      ];
      const name = (suit ?? "") + face(rankOf(card));
      if (card.getAttribute("aria-label") !== name)
        card.setAttribute("aria-label", name);
    }
    const play = Array.from(
      hand.querySelectorAll<HTMLButtonElement>(".mx-4 button"),
    ).find((b) => b.textContent?.trim().endsWith("出牌"));
    const invalid = !!play?.disabled && picked.length > 0;
    const combo = ddzCombo(picked.map((c) => Number(c.id)));
    const summary = picked.length
      ? [
          invalid ? "暂不能出" : combo?.label,
          `已选 ${picked.length} 张`,
          invalid ? null : `出后剩 ${all.length - picked.length} 张`,
        ]
          .filter(Boolean)
          .join(" · ")
      : rank
        ? `${face(rank)} × ${count}`
        : "";
    if (detail.textContent !== summary) detail.textContent = summary;
    clear.hidden = !picked.length;
    strip.hidden = !summary;
    strip.toggleAttribute("data-invalid", invalid);
  };
  const over = (event: Event) => {
    const card =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>(".ddz-my-poker")
        : null;
    if (pointed === card) return;
    pointed = card;
    update();
  };
  const leave = () => {
    pointed = null;
    update();
  };
  const reset = () => {
    for (const card of cards().filter(chosen)) card.click();
  };
  const dragging = () => hand.setAttribute("data-selecting", "");
  const dropped = () => hand.removeAttribute("data-selecting");
  const keydown = (event: KeyboardEvent) => {
    if (
      event.target instanceof HTMLElement &&
      hand.contains(event.target) &&
      event.target.matches(".ddz-my-poker") &&
      !event.altKey &&
      !event.metaKey &&
      !event.ctrlKey &&
      ["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)
    ) {
      const all = cards();
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? all.length - 1
            : all.indexOf(event.target) + (event.key === "ArrowLeft" ? -1 : 1);
      event.preventDefault();
      event.stopPropagation();
      all[next]?.focus({ preventScroll: true });
      return;
    }
    if (
      event.key !== "Escape" ||
      event.defaultPrevented ||
      event.isComposing ||
      event.repeat ||
      clear.hidden ||
      !hand.isConnected ||
      hand.hasAttribute("data-selecting") ||
      document.querySelector('[role="dialog"],[role="menu"]')
    )
      return;
    if (
      event.target instanceof Element &&
      event.target.closest("input,textarea,[contenteditable]")
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    reset();
  };
  const observer = new MutationObserver((records) => {
    if (records.some((record) => !strip.contains(record.target))) update();
  });
  observer.observe(hand, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["style", "disabled"],
  });
  hand.addEventListener("dragstart", dragging);
  document.addEventListener("dragend", dropped, true);
  window.addEventListener("blur", dropped);
  clear.addEventListener("click", reset);
  hand.addEventListener("pointerover", over);
  hand.addEventListener("pointerleave", leave);
  hand.addEventListener("focusin", over);
  hand.addEventListener("focusout", leave);
  document.addEventListener("keydown", keydown, true);
  update();
  return () => {
    observer.disconnect();
    dropped();
    hand.removeEventListener("dragstart", dragging);
    document.removeEventListener("dragend", dropped, true);
    window.removeEventListener("blur", dropped);
    document.removeEventListener("keydown", keydown, true);
    hand.removeEventListener("pointerover", over);
    hand.removeEventListener("pointerleave", leave);
    hand.removeEventListener("focusin", over);
    hand.removeEventListener("focusout", leave);
    strip.remove();
    for (const card of cards()) {
      card.removeAttribute("data-same-rank");
      card.removeAttribute("aria-pressed");
      card.removeAttribute("aria-label");
    }
  };
}
