import type { MinerCharacterId } from "../../domain/miner/types";

const ink = "rgb(58 29 32)";
const cream = "rgb(255 245 201)";
const brass = "rgb(255 186 35)";
const red = "rgb(226 57 45)";
const coal = "rgb(56 42 55)";
const rust = "rgb(167 62 31)";

function Headgear({ job }: { job: MinerCharacterId }) {
  switch (job) {
    case "miner":
      return (
        <>
          <path d="M-32-5 Q-32-36 -4-36 Q27-37 30-8" fill={brass} />
          <path
            d="M-26-12Q-22-28-12-28"
            fill="none"
            stroke={cream}
            strokeWidth="4"
          />
          <path d="M-9-13 -11-34 Q-5-41 6-36L8-13" fill="rgb(255 212 60)" />
          <path
            d="M-34-10 Q-8-17 32-13 L38-8Q39-4 32-5Q5-8-30-1Z"
            fill="rgb(255 159 19)"
          />
          <circle cx="10" cy="-19" r="12" fill="rgb(102 80 69)" />
          <circle cx="10" cy="-19" r="8" fill={cream} strokeWidth="2" />
          <circle cx="8" cy="-21" r="4" fill="white" stroke="none" />
        </>
      );
    case "strongman":
      return (
        <>
          <path
            d="M-31-8 Q-44-16 -34-24 Q-31-36 -20-32 Q-12-46 2-36 Q16-43 22-32 Q38-34 32-12L25-6Z"
            fill={coal}
          />
          <path
            d="M-28-21Q-26-28-19-26M-10-30Q-6-34-1-31"
            fill="none"
            stroke="rgb(114 79 82)"
            strokeWidth="4"
          />
          <path d="M-25-12 Q-36-25-44-14L-37-7L-44 2Q-35 4-25-4Z" fill={red} />
          <path d="M-31-17Q-9-24 31-19L30-7Q7-12-30-4Z" fill={red} />
          <path d="M-26-12Q-7-18 10-16" stroke="rgb(255 139 86)" fill="none" />
          <path d="M16-18l5 5-5 4-5-5Z" fill={cream} stroke="none" />
        </>
      );
    case "merchant":
      return (
        <>
          <path
            d="M-27 -10 -31-35 Q-15-43 23-38 L20-13Z"
            fill="rgb(64 56 90)"
          />
          <path d="M-24-32 -23-22" stroke="rgb(132 127 154)" strokeWidth="5" />
          <path d="M-27-21 Q-4-26 21-22L22-12 -27-9Z" fill="currentColor" />
          <path
            d="M-34-9 Q-20-16 31-15 Q43-12 30-7 Q8-9-30-2 Q-38-1-34-9Z"
            fill={coal}
          />
          <path d="M9-17l7-9 7 8-7 8Z" fill={brass} />
          <path d="M13-18l3-4 3 4-3 4Z" fill={cream} stroke="none" />
        </>
      );
    case "beastTamer":
      return (
        <>
          <path
            d="M-32 1Q-37-12-32-36Q-23-37-15-30Q0-35 13-30Q19-37 29-38L32-10L28 0Q10-21-16-9Z"
            fill="rgb(239 108 39)"
          />
          <path
            d="M-27-29l10 6-12 5ZM24-30l-8 7 10 4Z"
            fill="rgb(255 204 161)"
            stroke="none"
          />
          <path
            d="M-9-29l4 7 3-8M12-28l-2 6 5-5"
            fill={rust}
            stroke={rust}
            strokeWidth="2"
          />
          <path
            d="M-13-15 Q-6-22 4-13 Q11-22 20-14 Q13-9 4-10Z"
            fill={cream}
            stroke="none"
          />
          <path d="M0-17h8l-4 4Z" fill={ink} strokeWidth="2" />
        </>
      );
  }
}

export function PartyMiner({
  character,
  happy,
}: {
  character: MinerCharacterId;
  happy: boolean;
}) {
  const muscle = character === "strongman";
  const miner = character === "miner";
  const trader = character === "merchant";
  const tamer = character === "beastTamer";
  const skin = muscle
    ? "rgb(164 79 48)"
    : tamer
      ? "rgb(250 167 100)"
      : "rgb(255 191 123)";
  const hair = miner ? cream : tamer ? rust : coal;
  return (
    <g
      stroke={ink}
      strokeWidth="3.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <g transform="translate(-4.5 0) scale(.1)">
        <path
          d="M-29 -4Q-32-31-12-43L14-41Q34-39 31-4Z"
          fill={trader ? coal : "currentColor"}
        />
        <path d="M-16-38 -10-21 5-14 19-36Z" fill={cream} />
        <path
          d="M-20-37 -16-3H16L21-37"
          fill={trader ? coal : "rgb(40 103 132)"}
        />
        <path d="M-17-37Q3-28 23-39L14-24 4-17-19-29Z" fill="currentColor" />
        <circle cx="-10" cy="-12" r="2.4" fill={brass} stroke="none" />
        <path
          d="M-22-33Q-33-30-31-16Q-29-6-12-10L-11-24Z"
          fill={muscle ? skin : "currentColor"}
        />
        <path
          d="M-12-24Q-5-30 0-23L2-12Q0-5-12-7L-18-14Z"
          fill="rgb(161 75 36)"
        />
      </g>
      <g className="party-head">
        <g transform="translate(-4.5 -6) scale(.1)">
          {tamer && (
            <path
              d="M-20 0 Q-49 2-34 20Q-46 32-24 37L-13 23H18L26 34 Q43 28 32 15Q43-2 19-1Z"
              fill={rust}
            />
          )}
          <path
            d="M-29-4 Q-28-24 0-24 Q29-21 29 2 L29 12Q26 29 5 29Q-19 30-23 18Q-37 18-34 6 Q-33 2-27 4Z"
            fill={skin}
          />
          <path
            d="M-27-4Q-19-15-6-7L-17 0 -18 9 -24 4Z"
            fill={hair}
            strokeWidth="2"
          />
          {muscle && (
            <path
              d="M-20 13Q-11 22 3 20 Q20 22 28 12 Q28 33 3 32Q-17 31-20 13Z"
              fill={hair}
            />
          )}
          <Headgear job={character} />
          {!happy && (
            <>
              <path
                d={
                  muscle
                    ? "M-10-4L-3-1 M15-1L23-4"
                    : "M-12-2Q-8-5-4-3 M16-4Q20-6 24-4"
                }
                fill="none"
                stroke={ink}
                strokeWidth={muscle ? 4 : 2.7}
              />
              {[-6, 19].map((x) => (
                <g key={x} fill={ink} stroke="none">
                  <ellipse cx={x} cy="6" rx="3.6" ry="5.2" />
                  <circle cx={x + 1} cy="4" r="1.4" fill="white" />
                </g>
              ))}
            </>
          )}
          {happy && (
            <path
              d="M-13 6Q-7-4-1 6M13 5Q19-4 24 5"
              fill="none"
              strokeWidth="4"
            />
          )}
          {trader && (
            <g fill="none" stroke={brass} strokeWidth="2.3">
              <path d="M27 6Q34 20 25 24" />
              <circle cx="19" cy="5" r="8.6" />
            </g>
          )}
          <ellipse
            cx="-13"
            cy="13"
            rx="5"
            ry="2.8"
            fill={muscle ? "rgb(208 107 64)" : "rgb(245 105 73)"}
            stroke="none"
          />
          {happy ? (
            <path
              d="M-5 15Q7 17 18 14Q16 28 6 28 Q-2 28-5 15Z"
              fill="rgb(199 54 57)"
              strokeWidth="3"
            />
          ) : (
            <path d="M0 18 Q8 24 15 17" fill="none" strokeWidth="3" />
          )}
          {(miner || trader) && (
            <path
              d={
                trader
                  ? "M6 14 Q-1 8-11 16 Q-16 19-18 12 Q-21 26 6 19 Q29 26 30 12 Q26 18 21 15 Q14 9 6 14Z"
                  : "M5 13 Q-7 6-13 15L-21 21Q-10 31 6 21Q22 28 30 18L23 16Q14 8 5 13Z"
              }
              fill={hair}
              strokeWidth="2.6"
            />
          )}
          {!tamer && (
            <ellipse
              cx="7"
              cy="11"
              rx="7.8"
              ry="5.3"
              fill={muscle ? "rgb(208 107 64)" : "rgb(251 138 81)"}
              strokeWidth="2.3"
            />
          )}
        </g>
      </g>
    </g>
  );
}

export function PartyPortrait({
  character,
  happy = false,
}: {
  character: MinerCharacterId;
  happy?: boolean;
}) {
  return (
    <svg
      aria-hidden="true"
      className="party-portrait"
      viewBox="-9.45 -10.5 9.9 10.5"
    >
      <PartyMiner character={character} happy={happy} />
    </svg>
  );
}
