import type { GameKind } from "../../domain/catalogue";
import { MahjongTile } from "../mahjong/MahjongTile";
import { PartyPortrait } from "../miner/PartyMiner";

export function roomArt(kind: GameKind) {
  if (kind === "uno" || kind === "scmj" || kind === "miner" || kind === "sgs")
    return kind;
}

export function RoomArt({
  kind,
}: {
  kind: NonNullable<ReturnType<typeof roomArt>>;
}) {
  return (
    <span className="room-art" aria-hidden="true">
      {kind === "miner" && (
        <>
          <PartyPortrait character="merchant" happy />
          <PartyPortrait character="miner" happy />
        </>
      )}
      {kind === "scmj" &&
        [12, 16, 20].map((tile) => <MahjongTile key={tile} tile={tile} />)}
      {kind === "uno" &&
        ["2", "5", "7"].map((value) => (
          <svg viewBox="0 0 42 62" key={value}>
            <rect
              x="1"
              y="1"
              width="40"
              height="60"
              rx="5"
              fill="currentColor"
              stroke="white"
              strokeWidth="2"
            />
            <ellipse
              cx="21"
              cy="31"
              rx="14"
              ry="24"
              transform="rotate(27 21 31)"
              fill="white"
            />
            <text
              x="21"
              y="41"
              textAnchor="middle"
              fontSize="29"
              fontWeight="900"
              fill="currentColor"
            >
              {value}
            </text>
          </svg>
        ))}
    </span>
  );
}
