import { useRef, type PointerEvent } from "react";
import "./desktop-hand.css";

export function Energy({
  value,
  cost,
  after,
}: {
  value: number;
  cost?: number;
  after?: number;
}) {
  const remaining = after ?? value - (cost ?? 0);
  return (
    <div
      className="exp-energy"
      data-empty={!value}
      aria-label={`能量 ${value}，基础能量 3${after !== undefined ? `，打出后 ${after}` : ""}`}
      title="每回合基础能量为 3，蓄能可以超过基础值"
    >
      <div className="exp-orb">
        <svg viewBox="0 0 144 144" aria-hidden="true">
          <circle
            cx="72"
            cy="72"
            r="56"
            fill="rgb(79 43 35)"
            stroke="rgb(36 20 24)"
            strokeWidth="6"
          />
          {[0, 90, 180, 270].map((a) => (
            <g key={a} transform={`rotate(${a} 72 72)`}>
              <path
                d="M29 34Q43 18 60 17L72 2L84 17Q103 18 115 34L102 42H42Z"
                stroke="rgb(52 28 26)"
                strokeWidth="3"
                strokeLinejoin="round"
                fill="rgb(177 98 50)"
              />
              <path
                d="M31 33Q49 15 63 20L72 5V28L61 26Z"
                fill="rgb(255 220 134)"
              />
              <path d="M72 5L82 20L72 28Z" fill="rgb(227 140 61)" />
              <path d="M72 13L76 20L72 23L68 20Z" fill="rgb(97 45 29)" />
            </g>
          ))}
          <circle
            cx="72"
            cy="72"
            r="47"
            fill="rgb(121 35 30)"
            stroke="rgb(255 194 95)"
            strokeWidth="3"
          />
          <circle cx="72" cy="72" r="42" fill="rgb(201 60 30)" />
          {[0, 120, 240].map((a) => (
            <g key={a} transform={`rotate(${a} 72 72)`}>
              <path
                fill="rgb(251 115 33)"
                d="M32 61Q49 14 92 37Q64 30 60 56Q52 80 32 61"
              />
              <path
                fill="rgb(255 201 78)"
                d="M35 58Q51 25 80 34Q56 36 52 50Q46 61 35 58"
              />
              <path fill="rgb(255 240 158)" d="M42 50Q50 36 66 36L56 40Z" />
            </g>
          ))}
          {[0, 1, 2].map((slot) => (
            <path
              key={slot}
              transform={`rotate(${(1 - slot) * 18} 72 72)`}
              d="M72 104l6 7-6 7-6-7Z"
              fill={
                slot >= value || (after !== undefined && slot >= after)
                  ? "rgb(70 33 27)"
                  : "rgb(255 237 155)"
              }
              stroke={slot < value ? "rgb(255 198 99)" : "rgb(125 61 31)"}
              strokeWidth="2"
            />
          ))}
          <path
            fill="rgb(255 172 38)"
            d="M72 36L80 61L101 72L80 80L72 108L63 83L42 72L63 63Z"
          />
          <ellipse cx="72" cy="72" rx="39" ry="24" fill="rgb(76 17 13 / 68%)" />
        </svg>
        <strong key={value}>
          {value}
          <small>/3</small>
        </strong>
      </div>
      <span>
        {remaining < 0
          ? "能量不足"
          : after !== undefined
            ? `打出后 ${after}`
            : cost !== undefined
              ? `费用 ${cost}`
              : "能量"}
      </span>
    </div>
  );
}

// Capture on the pressed button, leaving native clicks and keyboard activation intact.
export function useCardDrag(
  start: (id: string) => void,
  cancel: () => void,
  drop: (id: string, target?: string) => void,
  aimAt: (id: string, target?: string) => void,
  valid: (id: string, target?: string) => boolean,
) {
  const press = useRef<{
    id: string;
    x: number;
    y: number;
    button: HTMLButtonElement;
    pointer: number;
    active: boolean;
  } | null>(null);
  const line = useRef<SVGSVGElement>(null);
  const suppress = useRef(false);
  const clear = () => {
    press.current = null;
    if (line.current) line.current.style.display = "none";
  };
  function aim(e: PointerEvent) {
    const hit = document.elementFromPoint(e.clientX, e.clientY);
    const table = e.currentTarget.closest(".expedition-table");
    const unit = hit?.closest<HTMLElement>("[data-exp-target]");
    const direct = hit?.closest(".exp-scene") && !unit;
    return hit && table?.contains(hit) ? { unit, direct } : undefined;
  }
  const handlers = {
    onPointerDown(e: PointerEvent) {
      const button = (e.target as Element).closest<HTMLButtonElement>(
        ".exp-card-main",
      );
      const id = button?.closest<HTMLElement>("[data-card-instance]")?.dataset
        .cardInstance;
      suppress.current = false;
      if (!id || !button || button.disabled || e.button !== 0 || !e.isPrimary)
        return;
      button.setPointerCapture(e.pointerId);
      press.current = {
        id,
        x: e.clientX,
        y: e.clientY,
        button,
        pointer: e.pointerId,
        active: false,
      };
    },
    onPointerMove(e: PointerEvent) {
      const p = press.current;
      if (!p || p.pointer !== e.pointerId || !line.current) return;
      if (!p.active) {
        if (Math.hypot(p.x - e.clientX, p.y - e.clientY) < 8) return;
        p.active = true;
        suppress.current = true;
        start(p.id);
      }
      const svg = line.current;
      svg.style.display = "block";
      const bounds = svg.getBoundingClientRect();
      const origin = p.button.getBoundingClientRect();
      const x = origin.left + origin.width / 2 - bounds.left,
        y = origin.top - bounds.top,
        tx = e.clientX - bounds.left,
        ty = e.clientY - bounds.top;
      const bend = (y + ty) / 2 - Math.min(145, Math.abs(tx - x) * 0.28);
      const arc = `M${x} ${y} Q${x} ${bend} ${tx} ${ty}`;
      svg
        .querySelectorAll("path[data-arc]")
        .forEach((path) => path.setAttribute("d", arc));
      const angle = (Math.atan2(ty - bend, tx - x) * 180) / Math.PI;
      svg
        .querySelector("circle")
        ?.setAttribute("transform", `translate(${x} ${y})`);
      svg
        .querySelector("g")
        ?.setAttribute("transform", `translate(${tx} ${ty}) rotate(${angle})`);

      const hit = aim(e);
      const target = hit?.unit?.dataset.expTarget;
      aimAt(p.id, target);
      svg.dataset.valid = String(
        !!(target || hit?.direct) && valid(p.id, target),
      );
    },
    onPointerUp(e: PointerEvent) {
      const p = press.current;
      if (!p || p.pointer !== e.pointerId) return;
      clear();
      if (!p.active) return;
      const hit = aim(e);
      if (hit?.unit || hit?.direct) drop(p.id, hit.unit?.dataset.expTarget);
      else cancel();
    },
    onLostPointerCapture() {
      if (press.current?.active) cancel();
      clear();
    },
    onClickCapture(e: React.MouseEvent) {
      if (suppress.current && e.detail > 0) {
        e.stopPropagation();
        suppress.current = false;
      }
    },
  };
  return {
    handlers,
    clear,
    guide: (
      <svg ref={line} className="exp-aim-line" aria-hidden="true">
        <path data-arc="" fill="none" stroke="var(--wood)" strokeWidth="8" />
        <path data-arc="" fill="none" stroke="currentColor" strokeWidth="5" />
        <path data-arc="" fill="none" stroke="var(--cream)" strokeWidth="1.5" />
        <circle
          r="6"
          fill="currentColor"
          stroke="var(--wood)"
          strokeWidth="2"
        />
        <g stroke="var(--wood)" strokeWidth="2.5" strokeLinejoin="round">
          <path d="M7 0L-23 -13L-17 0L-23 13Z" fill="currentColor" />
          <path d="M-13 0L-19 -8L1 0Z" fill="var(--cream)" stroke="none" />
          <path d="M-26 -6L-21 0L-26 6L-31 0Z" fill="var(--cream)" />
        </g>
      </svg>
    ),
  };
}
