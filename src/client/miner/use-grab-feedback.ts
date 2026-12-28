import { useEffect, useRef, useState } from "react";
import type { MinerView } from "../../domain/miner/types";
import { grabEvents, adjacentGrabFrame, type GrabEvent } from "./grab-events";

type Flash = GrabEvent & { id: number; until: number };

// A single lastAction can be overwritten by another player in the same tick.
// Keep the short-lived visual confirmations independent of the room log.
export function useGrabFeedback(
  view: MinerView,
  frozen: boolean,
  version?: number,
) {
  const previous = useRef({ view, frozen, version });
  const sequence = useRef(0);
  const [flashes, setFlashes] = useState<Flash[]>([]);

  useEffect(() => {
    const last = previous.current;
    previous.current = { view, frozen, version };
    if (
      frozen ||
      last.frozen ||
      !adjacentGrabFrame(last.view, view) ||
      (version !== undefined &&
        last.version !== undefined &&
        version < last.version)
    ) {
      setFlashes((old) => (old.length ? [] : old));
      return;
    }
    if (
      view === last.view ||
      (typeof document !== "undefined" && document.hidden)
    )
      return;
    const events = grabEvents(last.view, view);
    if (!events.length) return;
    const now = performance.now();
    const next = events.map((event) => ({
      ...event,
      id: ++sequence.current,
      until: now + (event.kind === "bank" ? 1030 : 480),
    }));
    setFlashes((old) => [
      ...old.filter(
        (f) =>
          f.until > now &&
          !next.some(
            (n) =>
              n.seat === f.seat &&
              (n.kind === f.kind ||
                (["haul", "miss"].includes(n.kind) &&
                  ["haul", "miss"].includes(f.kind))),
          ),
      ),
      ...next,
    ]);
  }, [view, frozen, version]);

  useEffect(() => {
    if (!flashes.length) return;
    const until = Math.min(...flashes.map((f) => f.until));
    const timer = setTimeout(
      () => setFlashes((old) => old.filter((f) => f.until > until)),
      Math.max(0, until - performance.now()),
    );
    return () => clearTimeout(timer);
  }, [flashes]);

  return flashes;
}
