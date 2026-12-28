import type { StoryEventId } from "../../domain/expedition/world";
import "./desktop-journey.css";

const motifs = {
  spring:
    "M12 57Q38 49 60 57T108 57Q60 88 12 57ZM60 55Q38 53 60 19Q82 53 60 55ZM40 47Q36 30 23 33L32 42M80 47Q84 30 97 33L88 42",
  forge:
    "M15 33H105Q99 45 75 47L68 61H81V68H39V61H52L45 47Q20 47 15 33ZM48 25L36 13L44 5L56 17ZM68 23L82 9L87 14L73 28Z",
  altar:
    "M25 64H95V72H25ZM34 63L40 43H80L86 63ZM26 34H94V43H26ZM60 7L69 19L60 31L51 19Z",
  caravan:
    "M24 54V35Q25 12 60 12T96 35V54ZM18 54H103M32 54V33H62V54M70 54V33H88V54M39 54A9 9 0 1 0 39.1 54M82 54A9 9 0 1 0 82.1 54",
  library:
    "M60 30Q45 15 22 19V58Q42 55 60 68Q78 55 98 58V19Q75 15 60 30V68M32 31L49 35M32 41L49 45M71 35L88 31M71 45L88 41",
  nest: "M20 37Q60 65 100 37Q95 72 60 70Q25 72 20 37ZM42 40L24 24M66 47L92 30M32 59L85 47M43 49L75 66",
  mirror:
    "M60 8A24 28 0 1 0 60.1 8M60 64V73M44 73H76M65 10L54 32L68 42L53 63M54 32L39 38",
  campfire:
    "M60 57Q32 54 45 28L52 37Q64 24 58 6Q86 24 72 40L82 32Q85 52 60 57ZM32 57L86 73M88 57L34 73",
  gardener:
    "M60 52V39Q60 15 89 15Q89 43 60 43Q29 43 29 22Q55 21 60 39M24 67L43 52H77L96 67ZM59 53L47 67",
  vault:
    "M28 37V26Q28 15 40 15H80Q92 15 92 26V37ZM28 37H92V66H28ZM52 32H68V48H52ZM38 37V66M82 37V66M60 38V42",
  remove: "M30 27L55 14L79 57L54 70ZM70 17L90 25L81 46M24 66L95 8",
} satisfies Record<StoryEventId | "remove", string>;

function Woodcut({ kind }: { kind: keyof typeof motifs }) {
  return (
    <svg
      className="exp-woodcut"
      viewBox="0 0 120 80"
      aria-hidden="true"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <circle cx="60" cy="40" r="37" fill="currentColor" opacity=".11" />
      <path
        d="M10 20L12 26L18 28L12 30L10 36L8 30L2 28L8 26ZM108 43L111 48L116 50L111 52L108 58L106 52L100 50L106 48Z"
        fill="rgb(200 138 63)"
      />
      <path
        d={motifs[kind]}
        stroke="currentColor"
        strokeWidth="3.3"
        fill="rgb(255 243 208)"
        fillRule="evenodd"
      />
    </svg>
  );
}
export function EventScene({ event }: { event: StoryEventId }) {
  return (
    <div className="exp-story-art">
      <Woodcut kind={event} />
    </div>
  );
}
export function CampMark({ kind }: { kind: "rest" | "forge" | "remove" }) {
  return <Woodcut kind={kind === "rest" ? "campfire" : kind} />;
}
