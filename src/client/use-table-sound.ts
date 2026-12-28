import { useEffect, useRef } from "react";
import type { GameSnapshot } from "./OriginalGame";
import { cuePlayer } from "./sound";
import { adjacentGrabFrame } from "./miner/grab-events";
import { ddzDealCues, tableCues } from "./table-cues";

export function useTableSound(
  snapshot: GameSnapshot,
  volume: number,
  motion: boolean,
  rate: number,
) {
  const previous = useRef<GameSnapshot>();
  useEffect(() => {
    const before = previous.current;
    previous.current = snapshot;
    if (!volume || snapshot.paused || !snapshot.state) return;
    const startingDdz =
      snapshot.kind === "ddz" &&
      snapshot.state.kind === "ddz" &&
      snapshot.seats.length === 3 &&
      snapshot.state.view.rule !== 2 &&
      snapshot.state.view.state === 0 &&
      snapshot.state.view.playerRestCardCounts[1] === 17 &&
      snapshot.state.view.playerRestCardCounts[2] === 17 &&
      (!before ||
        !before.state ||
        before.kind !== "ddz" ||
        before.state?.kind !== "ddz" ||
        before.room !== snapshot.room ||
        before.actor !== snapshot.actor ||
        before.playId !== snapshot.playId);
    if (startingDdz) {
      const stop = cuePlayer.contacts(ddzDealCues(motion), volume, rate);
      if (!stop) return;
      const hide = () => {
        if (document.hidden) stop();
      };
      document.addEventListener("visibilitychange", hide);
      return () => {
        document.removeEventListener("visibilitychange", hide);
        stop();
      };
    }
    if (
      !before?.state ||
      snapshot.room !== before.room ||
      snapshot.actor !== before.actor ||
      snapshot.playId !== before.playId ||
      snapshot.version <= before.version
    )
      return;
    if (snapshot.version > before.version + 1) {
      if (
        before.paused ||
        before.state.kind !== "miner" ||
        snapshot.state.kind !== "miner" ||
        !adjacentGrabFrame(before.state.view, snapshot.state.view)
      )
        return;
    }
    const cues = tableCues(
      before.state,
      snapshot.state,
      snapshot.actor,
      motion,
    );
    if (!cues.length) return;
    const stop = cuePlayer.contacts(cues, volume, rate);
    if (!stop) return;
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      stop();
    };
  }, [
    snapshot.room,
    snapshot.actor,
    snapshot.playId,
    snapshot.version,
    snapshot.kind,
    snapshot.paused,
    volume,
    motion,
    rate,
  ]);
}
