import { useState } from "react";
import { Room } from "../../domain/room";
import { Confirmation } from "../Confirmation";
import { loadPreferences } from "../preferences";
import { PracticeSession, usePracticeSound } from "../Practice";
import { useMobile } from "../use-mobile";
import { useMobileViewport } from "../use-mobile-viewport";
import { useMotion } from "../use-motion";

// This four-seat deal opens with a choice of reversing, skipping or changing colour.
function deal() {
  const room = new Room(
    "practice-uno",
    {
      kind: "uno",
      humans: 1,
      ai: Array.from({ length: 3 }, () => ({ difficulty: "easy" as const })),
      team: false,
      training: false,
      aiDelayMs: 0,
    },
    "table-12",
  );
  const token = room.claim("你");
  room.setReady(token, true);
  room.start(token);
  return { room, token, config: room.config };
}

export default function UnoPractice() {
  const [preferences] = useState(loadPreferences);
  const audio = usePracticeSound(preferences.tableSound, preferences.soundVolume);
  const mobile = useMobile();
  useMobileViewport(mobile);
  const motion = useMotion(true);
  const [session, reset] = useState(deal);
  const [run, setRun] = useState(0);
  return (
    <div
      className={mobile ? "app-shell mobile-shell" : "app-shell"}
      data-uno-practice=""
    >
      <Confirmation />
      <PracticeSession
        key={run}
        audio={audio}
        initialSession={session}
        source={session.config}
        animationActive={motion}
        onReset={() => {
          reset(deal());
          setRun((n) => n + 1);
        }}
        onClose={() => window.location.assign(window.location.pathname)}
      />
    </div>
  );
}
