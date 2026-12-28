import { useLayoutEffectSafe } from "../use-layout-effect";
import {
  SPLENDOR_DESKTOP_MIN_WIDTH,
  splendorFitColumnWidth,
  splendorFitScale,
} from "./fit";

type SurfaceRef = { current: HTMLDivElement | null };

export function useSplendorFit(
  surface: SurfaceRef,
  active: boolean,
  room: string,
  playId: string | undefined,
) {
  useLayoutEffectSafe(() => {
    const root = surface.current;
    if (!active || !root || typeof window === "undefined") return;
    const track = () => {
      const table = root.querySelector<HTMLElement>(".splendor-table");
      if (!table) return;
      const mobile =
        Boolean(root.closest(".mobile-shell")) ||
        (typeof window.matchMedia === "function" &&
          window.matchMedia("(pointer: coarse)").matches);
      const width = table.clientWidth;
      if (mobile || width < SPLENDOR_DESKTOP_MIN_WIDTH) {
        root.removeAttribute("data-ccbs-fit");
        root.style.removeProperty("--ccbs-fit-scale");
        return;
      }
      const tableStyle = getComputedStyle(table);
      const gap = parseFloat(tableStyle.columnGap || tableStyle.gap) || 8;
      const column = splendorFitColumnWidth(window.innerWidth);
      const scale = splendorFitScale({
        height: table.clientHeight,
        width: Math.max(0, width - column - gap),
      });
      root.setAttribute("data-ccbs-fit", "true");
      root.style.setProperty("--ccbs-fit-scale", String(scale));
    };
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        track();
      });
    };
    const observer =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(schedule)
        : null;
    const table = root.querySelector<HTMLElement>(".splendor-table");
    if (table) observer?.observe(table);
    else observer?.observe(root);
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", schedule);
      if (frame) cancelAnimationFrame(frame);
      root.removeAttribute("data-ccbs-fit");
      root.style.removeProperty("--ccbs-fit-scale");
    };
  }, [surface, active, room, playId]);
}
