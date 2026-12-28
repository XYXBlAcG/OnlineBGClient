import { useLayoutEffectSafe } from "../use-layout-effect";
import type { PoisonView } from "../../domain/types";
import { poisonCardInfo, poisonPotSummaries } from "./pots";

type SurfaceRef = { current: HTMLDivElement | null };

export function usePoisonAnnotations(
  surface: SurfaceRef,
  active: boolean,
  view: PoisonView | null | undefined,
  room: string,
  playId: string | undefined,
  version: number,
) {
  useLayoutEffectSafe(() => {
    const root = surface.current;
    if (!active || !root || !view || typeof window === "undefined") return;
    let applying = false;
    const apply = () => {
      if (applying || !surface.current) return;
      applying = true;
      try {
        const summaries = poisonPotSummaries(view.pots);
        for (let index = 0; index < 3; index++) {
          const pot = surface.current.querySelector<HTMLElement>(
            `.poison-pots > [data-guide-target="dy.pot"][data-guide-id="${index}"]`,
          );
          if (!pot) continue;
          const summary = summaries[index];
          pot.setAttribute("data-dy-pot", summary.color);
          pot.setAttribute("data-dy-pot-name", summary.name);
          pot.setAttribute("data-dy-total", String(summary.total));
          pot.setAttribute("data-dy-cap", String(summary.cap));
          pot.setAttribute("data-dy-status", summary.status);
          pot.setAttribute("data-dy-state-label", summary.statusLabel);
          pot.setAttribute(
            "data-dy-special-count",
            String(summary.specialCount),
          );
          pot.setAttribute(
            "data-dy-pot-label",
            `${summary.name} · ${summary.total}/${summary.cap} · ${summary.statusLabel}`,
          );
          pot.setAttribute("role", "group");
          pot.setAttribute(
            "aria-label",
            `${summary.name}，总值 ${summary.total}，上限 ${summary.cap}，${summary.statusLabel}`,
          );
        }
        surface.current
          .querySelectorAll<HTMLElement>(".dy-card[data-guide-id]")
          .forEach((card) => {
            const id = Number(card.getAttribute("data-guide-id"));
            const info = poisonCardInfo(id);
            card.setAttribute("data-dy-color", String(info.color));
            card.setAttribute("data-dy-value", String(info.value));
            card.setAttribute("data-dy-card-name", info.colorName);
            if (info.special) {
              card.setAttribute("data-dy-special", "true");
              card.setAttribute("aria-label", `剧毒牌 ${info.value}`);
            } else {
              card.removeAttribute("data-dy-special");
              card.removeAttribute("aria-label");
            }
          });
      } finally {
        applying = false;
      }
    };
    const observer = new MutationObserver(() => {
      if (!applying) apply();
    });
    observer.observe(root, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-guide-id", "class"],
    });
    apply();
    return () => {
      observer.disconnect();
      const current = surface.current;
      if (!current) return;
      current
        .querySelectorAll<HTMLElement>(
          ".poison-pots > [data-guide-target='dy.pot']",
        )
        .forEach((pot) => {
          for (const name of [
            "data-dy-pot",
            "data-dy-pot-name",
            "data-dy-total",
            "data-dy-cap",
            "data-dy-status",
            "data-dy-state-label",
            "data-dy-pot-label",
            "data-dy-special-count",
            "aria-label",
            "role",
          ])
            pot.removeAttribute(name);
        });
      current.querySelectorAll<HTMLElement>(".dy-card").forEach((card) => {
        for (const name of [
          "data-dy-color",
          "data-dy-value",
          "data-dy-card-name",
          "data-dy-special",
          "aria-label",
        ])
          card.removeAttribute(name);
      });
    };
  }, [surface, active, view, room, playId, version]);
}
