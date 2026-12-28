import { useEffect, useState } from "react";
import styles from "./SgsTable.module.css";

export interface Stroke {
  key: number;
  source: DOMRect;
  target: DOMRect;
  kind: "attack" | "duel" | "riposte" | "guard" | "trick" | "flame" | "thunder";
}

// A strike indicates intent. Only the health projection may show injury.
export function SgsImpact({
  stroke,
  table,
}: {
  stroke: Stroke;
  table: Element;
}) {
  const [done, finish] = useState(false);
  useEffect(() => {
    const end = () => finish(true);
    const timer = window.setTimeout(end, 820);
    window.addEventListener("resize", end);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("resize", end);
    };
  }, []);
  if (done) return null;
  const { source: a, target: b, kind } = stroke;
  const bounds = table.getBoundingClientRect();
  const dx = b.x + b.width / 2 - a.x - a.width / 2,
    dy = b.y + b.height / 2 - a.y - a.height / 2;
  const distance = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx),
    guard = kind === "guard";
  const scale = Math.min(1.15, b.width / 110);
  const inset = Math.min(b.width * 0.45, distance * 0.22);
  const x = b.x + b.width / 2 - bounds.x - Math.cos(angle) * inset;
  const y = b.y + b.height / 2 - bounds.y - Math.sin(angle) * inset;
  const bow =
    (bounds.width / 2 - x) * -dy + (bounds.height / 2 - y) * dx > 0 ? 1 : -1;
  const length = Math.max(
    0,
    distance - inset - Math.min(a.width * 0.38, distance * 0.22),
  );
  return (
    <svg className={styles.impact} data-stroke={kind} aria-hidden="true">
      <g transform={`translate(${x} ${y}) rotate(${(angle * 180) / Math.PI})`}>
        {!guard && (
          <g
            transform={`translate(${-length} 0) scale(${length / 600} ${bow * scale})`}
          >
            {(kind === "duel" || kind === "riposte") && (
              <g className={styles.cross}>
                <path
                  fill="#481708"
                  d="M-4 2Q113 -96 304 12L269 -3Q450 85 613 -4L573 33L595 23Q470 102 270 8L324 38Q120 -68 -4 2"
                />
                <path
                  fill={kind === "duel" ? "#ffca54" : "#cb431a"}
                  d="M-6 4Q97 -84 295 10L266 -6Q468 87 610 -5L569 32L581 28Q445 83 287 11L315 31Q113 -74 -6 4"
                />
                <path
                  fill="#fff6cb"
                  d="M1 0Q114 -64 301 16Q461 81 604 1Q467 88 298 19Q114 -57 1 0M276 30L348 50L302 40Z"
                />
              </g>
            )}
            {kind === "thunder" ? (
              <g className={styles.bolt}>
                <path
                  fill="currentColor"
                  d="M-5 1L142 40 125 8 302 48 282 -9 446 54 423 16 615 -4 447 31 480 83 316 20 340 79 154 23 173 60Z"
                />
                <path
                  fill="#fff"
                  d="M0 1L150 46 134 15 317 58 296 3 460 65 437 24 615 -4 438 28 464 72 303 10 323 66 141 20 158 51ZM317 61L265 104 284 104 243 140 293 99 277 99 325 61ZM441 26L481 -27 463 -20 500 -57 456 -17 474 -21 435 27Z"
                />
              </g>
            ) : (
              <g className={styles.slash}>
                <path
                  fill="#2b100c"
                  d="M-6 -3 Q126 55 294 50 L225 41 Q395 58 604 -4 L565 17 L588 13 Q438 80 232 74 L267 70 Q153 72 64 38 L109 50Z"
                />
                <path
                  fill="currentColor"
                  d="M-19 -12 Q131 65 343 51 L282 57 Q433 49 615 -6 L570 13 L585 11 Q414 71 242 65 L282 63 Q96 56 -19 -12"
                />
                <path
                  fill="#fff4be"
                  d="M-3 -3 Q226 113 610 -4 Q261 122 -3 -3M103 25 Q344 91 577 0 Q347 84 103 25"
                />
                <path
                  fill="#f3b455"
                  d="M50 43 Q183 96 408 62 Q207 103 50 43 M312 43 Q435 33 506 12 L468 24 L492 20Z"
                />
                <path
                  fill="currentColor"
                  d="M102 70L214 84 177 83ZM286 87L380 74 339 83ZM421 66L519 35 488 48Z"
                />
              </g>
            )}
          </g>
        )}
        <g transform={`scale(${scale})`}>
          <g className={styles.burst}>
            {guard ? (
              <>
                <path
                  fill="currentColor"
                  d="M-61 27C-83 -36 -5 -100 58 -36C-2 -76 -65 -31 -61 27 M67 -16C76 50 14 94 -45 43C17 77 62 31 67 -16"
                />
                <path
                  fill="#fff7cc"
                  d="M-53 34Q-75 -29 -20 -58Q-88 -26 -53 34 M57 -34Q80 12 29 55Q85 21 57 -34"
                />
              </>
            ) : (
              <>
                <path
                  fill="currentColor"
                  d="M-78 -20L-9 -8 10 -62 4 -10 39 -28 8 2 47 12 2 9 -18 58 -11 10 -51 29 -20 6Z"
                />
                <path
                  fill="#fffcde"
                  d="M-44 -7L-5 -4 8 -44 3 -4 32 -12 4 2 7 7 -3 5 -11 33 -9 5 -61 8 -21 2Z"
                />
              </>
            )}
            {kind === "duel" && (
              <path fill="#fff0c1" d="M-51 -69L9 2 45 65 -11 -6Z" />
            )}
          </g>
          <g className={styles.sparks}>
            {[13, 39, 74, 95, 114, 125, 163, 202, 224, 243, 269, 308, 342].map(
              (angle, i) => (
                <path
                  key={angle}
                  transform={`rotate(${angle}) translate(${(guard ? 53 : 19) + (i % 4) * 10} 0)`}
                  fill={i % 3 ? "#ffebaa" : "currentColor"}
                  d={i % 2 ? "M0 0L25 -2 28 1Z" : "M0 0L10 -2 14 2 8 3Z"}
                />
              ),
            )}
          </g>
        </g>
      </g>
    </svg>
  );
}
