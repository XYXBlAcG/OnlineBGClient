import { handColumnOffsets } from "./hand-layout";
import { bindHandFeedback } from "./hand-feedback";
import { useLayoutEffectSafe } from "../use-layout-effect";

type SurfaceRef = { current: HTMLDivElement | null };

export function useDdzEnhancements(
  surface: SurfaceRef,
  active: boolean,
  view: { playerRestCardCounts: number[]; isFinish: boolean } | null,
  actor: number,
  selfRole: string | null,
  remaining: number,
  room: string,
  playId: string | undefined,
  version: number,
  interactive = false,
) {
  useLayoutEffectSafe(() => {
    const hand =
      surface.current?.querySelector<HTMLElement>(".table-hand-region");
    if (!active || !interactive || !hand || hand.closest(".mobile-shell"))
      return;
    return bindHandFeedback(hand);
  }, [surface, active, interactive, room, playId, actor]);
  // Align from the deal onwards, including bidding and pause transitions.
  useLayoutEffectSafe(() => {
    const hand =
      surface.current?.querySelector<HTMLElement>(".table-hand-region");
    if (!active || !hand || hand.closest(".mobile-shell")) return;
    const cards = Array.from(
      hand.querySelectorAll<HTMLElement>(".ddz-my-poker[id]"),
    );
    const lefts = cards.map((card) => parseFloat(card.style.left));
    if (!lefts.every(Number.isFinite)) return;
    const offsets = new Map(
      handColumnOffsets(lefts).map(({ left, offset }) => [left, offset]),
    );
    cards.forEach((card, i) => {
      const value = offsets.get(lefts[i]) + "px";
      if (card.style.getPropertyValue("--ddz-column-offset") !== value)
        card.style.setProperty("--ddz-column-offset", value);
    });
  }, [surface, active, room, playId, actor, remaining, version]);
  useLayoutEffectSafe(() => {
    const root = surface.current;
    if (!active || !root) return;
    root.setAttribute("data-ddz-enhanced", "true");
    return () => {
      root
        .querySelectorAll(".ddz-self-badge")
        .forEach((badge) => badge.remove());
      root.removeAttribute("data-ddz-enhanced");
    };
  }, [surface, active, room, playId, actor]);

  useLayoutEffectSafe(() => {
    const root = surface.current;
    if (!root || typeof window === "undefined") return;
    if (!active) {
      root
        .querySelectorAll(".ddz-self-badge")
        .forEach((badge) => badge.remove());
      return;
    }
    const hand = root.querySelector<HTMLElement>(".table-hand-region");
    if (!hand) return;
    let badge = hand.querySelector<HTMLElement>(":scope > .ddz-self-badge");
    if (!badge) {
      badge = document.createElement("div");
      badge.className = "ddz-self-badge";
      const role = document.createElement("span");
      role.className = "ddz-self-badge-role";
      const count = document.createElement("span");
      count.className = "ddz-self-badge-count";
      badge.append(role, count);
      hand.prepend(badge);
    }
    const roleKey = selfRole ?? "unknown";
    const roleText =
      selfRole === "landlord"
        ? "你 · 地主"
        : selfRole === "farmer"
          ? "你 · 农民"
          : "你";
    const countText = `余 ${remaining} 张`;
    if (badge.getAttribute("data-ddz-self-badge") !== roleKey)
      badge.setAttribute("data-ddz-self-badge", roleKey);
    if (badge.getAttribute("data-ddz-remaining") !== String(remaining))
      badge.setAttribute("data-ddz-remaining", String(remaining));
    const roleNode = badge.querySelector(".ddz-self-badge-role");
    const countNode = badge.querySelector(".ddz-self-badge-count");
    if (roleNode && roleNode.textContent !== roleText)
      roleNode.textContent = roleText;
    if (countNode && countNode.textContent !== countText)
      countNode.textContent = countText;
  }, [
    surface,
    active,
    view,
    actor,
    selfRole,
    remaining,
    room,
    playId,
    version,
  ]);
}
