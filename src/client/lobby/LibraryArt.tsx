import { memo, useId } from "react";
import { PartyMiner } from "../miner/PartyMiner";
import { PartySky } from "../miner/PartySky";
import { RoomArt } from "./RoomArt";
import type { LibraryEntry } from "./library-entries";

function MiningParty() {
  const id = useId();
  return (
    <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice">
      <g transform="translate(-180 95) scale(6.8)">
        <PartySky id={id} seats={3} />
      </g>
      <g transform="translate(134 165) scale(11)" color="rgb(145 84 202)">
        <PartyMiner character="merchant" happy />
      </g>
      <g transform="translate(286 165) scale(11)" color="rgb(38 167 138)">
        <PartyMiner character="beastTamer" happy />
      </g>
      <g transform="translate(231 182) scale(15.8)" color="rgb(219 76 35)">
        <PartyMiner character="miner" happy />
      </g>
    </svg>
  );
}

function Scene({ kind }: { kind: LibraryEntry }) {
  switch (kind) {
    case "miner":
      return <MiningParty />;
    case "uno":
    case "scmj":
      return <RoomArt kind={kind} />;
    default:
      return (
        <img
          src={`/art/lobby/${kind}.svg`}
          alt=""
          draggable={false}
          width="320"
          height="180"
        />
      );
  }
}

// Keep the small GameCover icons in the native preview and in-game menus.
export const LibraryArt = memo(function LibraryArt({
  kind,
}: {
  kind: LibraryEntry;
}) {
  return (
    <span aria-hidden="true" className="library-art" data-illustration={kind}>
      <Scene kind={kind} />
    </span>
  );
});
