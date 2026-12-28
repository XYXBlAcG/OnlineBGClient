import { useLayoutEffectSafe } from "../use-layout-effect";

type SurfaceRef = { current: HTMLDivElement | null };
type CatanPlayerLike = { resources?: number[]; cards?: number[] };

export function catanPlayerTotal(player: CatanPlayerLike | undefined) {
  return [...(player?.resources ?? []), ...(player?.cards ?? [])].reduce(
    (total, value) => total + (Number.isFinite(value) ? value : 0),
    0,
  );
}

export function useCatanStripAnnotations(
  surface: SurfaceRef,
  active: boolean,
  players: readonly CatanPlayerLike[] | null | undefined,
  room: string,
  playId: string | undefined,
) {
  useLayoutEffectSafe(() => {
    const root = surface.current;
    if (!active || !root || typeof window === "undefined") return;
    let applying = false;
    const apply = () => {
      if (applying || !surface.current) return;
      applying = true;
      try {
        const rows = Array.from(
          surface.current.querySelectorAll<HTMLElement>(
            ".catan-player-strip > div",
          ),
        ).filter((row) => row.querySelector(":scope > .game-avatar"));
        rows.forEach((row, index) => {
          const avatar = row.querySelector<HTMLElement>(
            ":scope > .game-avatar",
          );
          const seat = Number(avatar?.getAttribute("data-game-avatar"));
          const player = Number.isInteger(seat)
            ? players?.[seat]
            : players?.[index];
          const total = catanPlayerTotal(player);
          row.setAttribute("data-catan-total", String(total));
          row.setAttribute("data-catan-total-label", `余牌 ${total}`);
        });
      } finally {
        applying = false;
      }
    };
    const observer = new MutationObserver(() => {
      if (!applying) apply();
    });
    observer.observe(root, { subtree: true, childList: true });
    apply();
    return () => {
      observer.disconnect();
      root
        .querySelectorAll<HTMLElement>(".catan-player-strip > div")
        .forEach((row) => {
          row.removeAttribute("data-catan-total");
          row.removeAttribute("data-catan-total-label");
        });
    };
  }, [surface, active, players, room, playId]);
}
