import { skillMark } from "./skill-art";
import type { CardId } from "../../domain/expedition/content";

// The common cards use larger two-tone silhouettes. Smaller seals share a
// 32-unit engraving grid, keyed by the same motif as the full illustration.
const seals = {
  sweep: "M2 19Q21 23 29 5Q25 26 4 26L12 23ZM4 14Q16 17 23 8",
  castle:
    "M4 28V5H8V9H12V5H15V16H18V5H21V9H25V5H28V28ZM13 28V23A3 3 0 0 1 19 23V28",
  bandage: "M3 18L18 3L29 14L14 29ZM11 16H21M16 11V21",
  arrow: "M6 26L26 6M17 6H26V15M5 19L10 22L13 27M9 15L14 18L17 23",
  mark: "M16 3V10M16 22V29M3 16H10M22 16H29M16 6A10 10 0 1 1 15.99 6M16 14V18",
  sight: "M2 16Q16 -3 30 16Q16 35 2 16ZM16 11A5 5 0 1 1 15.99 11",
  poisonarrow:
    "M4 26L25 5H16M25 5V14M4 19L11 26M22 16Q13 27 22 28Q31 27 22 16Z",
  volley: "M3 21L19 5H13M19 5V11M8 25L25 8H20M25 8V14M15 28L29 14",
  wind: "M3 12H19Q28 12 24 6Q20 2 17 7M5 17H26M8 22H18Q25 22 22 27Q19 30 16 26",
  book: "M16 9Q11 5 3 6V24Q10 23 16 27Q22 23 29 24V6Q21 5 16 9V27M7 12L12 13M20 13L25 12",
  mist: "M4 11Q8 7 13 11T27 11M3 17Q8 13 14 17T29 17M6 23Q10 19 15 23T25 23",
  satchel: "M4 10H28V26H4ZM11 10V6H21V10M4 16L16 20L28 16M16 17V22",
  venom:
    "M10 4H22M13 4V12L6 23Q5 28 10 28H22Q27 28 26 23L19 12V4M10 18H22M16 21V24",
  banner: "M7 29V4Q12 2 17 6T27 6L24 12L27 18Q22 21 16 17T7 16",
  candle: "M10 28V14H22V28M6 28H26M16 2Q6 12 16 12Q23 12 16 2ZM18 14V20",
  quiver: "M5 14L18 17L13 29L5 27ZM10 15L14 4L17 8M15 16L24 5V11L20 13",
  helm: "M6 14Q7 3 16 3Q25 3 26 14V25L19 28V18L26 14H6L13 18V28L6 25ZM16 4V11",
  briar: "M5 27Q6 8 28 6Q26 26 5 27L22 12M12 20L10 6M19 15L25 18",
  fist: "M9 27L4 14L8 12L11 17V7H15V13V5H20V13V7H24V14V10H28L26 21L22 27ZM9 22H24",
  fan: "M16 28L2 12Q16 -3 30 12ZM16 28L10 7M16 28L22 7M8 18Q16 11 24 18",
  twin: "M3 4L11 7L25 25M29 4L21 7L7 25M4 19L13 28M19 28L28 19",
  sprout: "M16 29V16Q16 5 29 5Q29 17 16 17Q3 18 3 9Q13 8 16 17M8 28H24",
  wings:
    "M16 26Q4 25 3 6L14 12ZM16 26Q28 25 29 6L18 12ZM6 14L14 18M26 14L18 18",
  acid: "M16 3Q-2 27 16 29Q34 27 16 3ZM11 19Q10 23 15 24",
  potion: "M10 4H22M12 4V11A9 9 0 1 0 20 11V4M7 19Q12 15 16 19T25 19",
  distill:
    "M6 5H16L14 9V19L20 26H2L8 19V9ZM15 11L25 15M25 19Q19 27 25 28Q31 27 25 19",
  spark: "M16 2L19 12L29 16L19 19L16 30L13 19L3 16L13 12ZM5 5L8 8M24 24L27 27",
  blast: "M15 3L19 11L28 6L24 16L30 22L20 21L15 29L12 22L3 24L8 15L3 7L12 11Z",
  crystal: "M16 2L26 11L23 24L16 30L8 23L6 11ZM6 11L16 15L26 11M16 15V30",
  coil: "M16 16Q19 10 22 16Q23 23 15 23Q4 22 7 12Q12 1 23 7Q35 17 23 28",
  bolt: "M18 2L5 19H14L12 30L27 12H18Z",
  cannon: "M5 18L23 5L29 13L10 22ZM11 18A5 5 0 1 0 11.1 18M16 22L25 27H3",
  turret: "M7 24V14H23V24M4 26H27M10 14V8H21V14M21 9H29V12H21M14 19H16",
  rivet: "M10 5H22L28 16L22 27H10L4 16ZM16 11A5 5 0 1 1 15.99 11",
  repair: "M27 11Q28 21 18 18L8 28L4 24L14 14Q11 4 21 5L17 10L22 15Z",
  furnace: "M5 28V9H11V4H21V9H27V28ZM16 13Q5 26 16 26Q24 26 16 13Z",
  plate: "M5 9L12 4L16 10L20 4L27 9L23 15V27H9V15ZM9 15L16 18L23 15M16 18V26",
  chain: "M12 11L18 5Q29 1 27 13L21 19M20 21L14 27Q2 31 5 19L11 13M11 21L21 11",
  chart:
    "M4 22L10 9L21 18L28 5M3 21H6V24H3ZM8 7H12V11H8ZM19 16H23V20H19ZM26 3H30V7H26Z",
  comet: "M29 3L11 12A9 9 0 1 0 20 21ZM12 17A4 4 0 1 0 12.1 17",
  moon: "M20 4A13 13 0 1 0 28 21Q12 23 20 4Z",
  sun: "M16 9A7 7 0 1 1 15.99 9M16 2V5M16 27V30M2 16H5M27 16H30M6 6L8 8M24 24L26 26M6 26L8 24M24 8L26 6",
  nova: "M16 2L20 10L30 12L23 19L25 29L16 24L7 29L9 19L2 12L12 10Z",
  beam: "M4 28L15 11L20 16ZM16 3L18 8M24 10L29 5M23 15L30 17",
  echo: "M14 10Q19 16 14 22M19 6Q28 16 19 26M9 13L12 16L9 19L6 16Z",
  cross: "M12 4H20V12H28V20H20V28H12V20H4V12H12Z",
  prayer: "M16 4V23L6 28L3 22L8 18L13 5ZM16 4L20 5L24 18L29 22L26 28L16 23",
  lantern: "M6 9H26L22 25H10ZM9 9L16 3L23 9M16 13L19 19L16 22L13 19ZM8 28H24",
  safeguard: "M16 3L27 8V16Q26 24 16 29Q6 24 5 16V8ZM11 16L15 20L22 12",
  veil: "M3 9Q16 17 29 9L25 22L16 27L7 22ZM9 16L13 18M19 18L23 16",
  shroud: "M5 27L9 9Q16 0 23 9L27 27L16 23ZM10 16L14 18M18 18L22 16",
  dagger: "M6 26L13 19L19 20L27 4L12 13L13 19M7 14L18 25",
  portal: "M5 28V15A11 11 0 0 1 27 15V28ZM11 28V15A5 5 0 0 1 21 15V28",
  tower: "M9 28L11 12L7 8V4H13V8H19V4H25V8L21 12L23 28ZM16 15V20",
  ruby: "M3 11L9 5H23L29 11L16 28ZM3 11H29M16 28L11 11L16 5L21 11Z",
  bloodmoon: "M16 4A12 12 0 1 0 28 16Q14 20 16 4ZM23 3Q15 13 23 13Q31 13 23 3",
  bloodguard:
    "M16 3L27 8V16Q26 24 16 29Q6 24 5 16V8ZM16 10Q8 21 16 22Q24 21 16 10Z",
  scythe: "M8 29L18 4M9 5Q28 3 28 24Q22 11 9 5Z",
  die: "M4 4H28V28H4ZM10 10H11M16 16H17M22 22H23",
  loaded: "M5 5H27V27H5ZM10 10H11M21 10H22M10 16H11M21 16H22M10 22H11M21 22H22",
  toss: "M16 2L28 14L16 26L4 14ZM16 13V15M5 22L10 27M22 27L27 22",
  reroll:
    "M5 14A11 11 0 0 1 25 9L26 4M25 9H20M27 18A11 11 0 0 1 7 23L6 28M7 23H12",
  bank: "M5 12L16 4L27 12ZM8 16V24M16 16V24M24 16V24M4 28H28",
  jackpot: "M3 8L11 15L16 4L21 15L29 8L25 24H7ZM8 28H24",
  share: "M4 11H27L21 5M28 21H5L11 27",
  mirror: "M16 3A9 10 0 1 0 16.1 3M16 23V30M11 14L17 8M15 18L21 12",
  seal: "M6 13H26V28H6ZM10 13V9A6 6 0 0 1 22 9V13M16 18V23",
};
const crests = {
  sword: (
    <>
      <g transform="translate(65 39) rotate(39)">
        <path fill="rgb(255 249 233)" d="M0-35L6-22V9H-6V-22Z" />
        <path fill="currentColor" stroke="none" d="M0-30L4-21V8H0Z" />
        <path
          fill="rgb(210 163 86)"
          d="M-15 6L-5 9H5L15 6L16 10L4 14V26H-4V14L-16 10Z"
        />
        <path d="M-3 17H3M-3 21H3" />
        <path fill="rgb(255 249 233)" d="M0 24L5 29L0 34L-5 29Z" />
      </g>
      <path d="M42 22L31 35M44 30L38 37M89 40L98 30M95 42L105 31" />
    </>
  ),
  shield: (
    <>
      <path
        fill="rgb(255 249 233)"
        d="M65 10Q75 16 88 16V34Q88 53 65 68Q42 53 42 34V16Q55 16 65 10Z"
      />
      <path
        fill="currentColor"
        d="M65 16Q73 21 83 21V34Q83 50 65 62Q47 50 47 34V21Q57 21 65 16Z"
      />
      <path
        fill="rgb(255 249 233)"
        stroke="none"
        d="M65 17V61Q48 50 48 34V22Z"
      />
      <path
        fill="rgb(210 163 86)"
        stroke="rgb(255 249 233)"
        d="M65 22L69 33L79 37L69 41L65 52L61 41L51 37L61 33Z"
      />
    </>
  ),
  hammer: (
    <>
      <g transform="translate(67 35) rotate(38)">
        <path fill="rgb(210 163 86)" d="M-4-5H4V35L0 39L-4 35Z" />
        <path d="M-4 17L4 13M-4 23L4 19M-4 29L4 25" />
        <path fill="rgb(255 249 233)" d="M-24-21H19L24-16V-5L19 0H-24Z" />
        <path
          fill="currentColor"
          d="M-17-20V0H-23V-20ZM17-20H20L24-16V-5L17 0Z"
        />
        <path fill="rgb(210 163 86)" d="M-6-24H6V3H-6Z" />
        <path d="M-3-11L0-15L3-11L0-7Z" />
      </g>
      <path d="M35 34L23 27M38 29L31 19M83 51L96 55M89 43L105 43" />
    </>
  ),
  aegis: (
    <>
      <path
        fill="rgb(255 249 233)"
        d="M65 12L85 19V34Q85 49 65 63Q45 49 45 34V19Z"
      />
      <path d="M65 18L79 23V33Q79 45 65 55Q51 45 51 33V23Z" />
      <path
        fill="rgb(210 163 86)"
        d="M62 27H68V33H74V39H68V45H62V39H56V33H62Z"
      />
      <path
        fill="rgb(255 249 233)"
        d="M45 28L18 20L24 32L45 39ZM45 39L27 35L34 44L48 48ZM85 28L112 20L106 32L85 39ZM85 39L103 35L96 44L82 48Z"
      />
    </>
  ),
  ram: (
    <>
      <path d="M16 32L48 26M28 37L47 34M26 47L46 42M83 21L96 12M88 34H108M86 48L97 55" />
      <g transform="rotate(-17 64 39)">
        <path
          fill="rgb(255 249 233)"
          d="M40 17L62 10L84 17V38Q84 53 62 66Q40 54 40 38Z"
        />
        <path
          fill="currentColor"
          d="M45 21L62 16L79 21V37Q79 49 62 60Q45 49 45 37Z"
        />
        <path
          fill="rgb(210 163 86)"
          stroke="rgb(255 249 233)"
          d="M62 23L73 35L62 51L51 35Z"
        />
      </g>
      <path
        fill="rgb(210 163 86)"
        d="M87 20L93 26L105 17L100 29L112 32L99 35L103 48L92 39L86 43L89 31Z"
      />
    </>
  ),
};
function isSeal(key: ReturnType<typeof skillMark>): key is keyof typeof seals {
  return key in seals;
}
export function SkillMark({ card }: { card: CardId }) {
  const key = skillMark(card);
  return (
    <svg
      viewBox="0 0 130 78"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.2"
    >
      <circle
        cx="65"
        cy="39"
        r="33"
        fill="currentColor"
        opacity=".12"
        stroke="none"
      />
      <path strokeWidth="1.2" opacity=".55" d="M8 39h9M113 39h9" />
      <path
        fill="rgb(210 163 86)"
        stroke="none"
        d="M30 13l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM99 50l2 4 5 2-5 2-2 5-2-5-5-2 5-2Z"
      />
      {isSeal(key) ? (
        <path
          transform="translate(34 8) scale(1.94)"
          strokeWidth="1.9"
          d={seals[key]}
          fill="rgb(255 249 232)"
        />
      ) : (
        crests[key]
      )}
    </svg>
  );
}
