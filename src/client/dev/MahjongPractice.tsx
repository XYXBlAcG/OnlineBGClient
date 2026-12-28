import { useMemo, useState } from "react";
import { configSchema } from "../../domain/protocol";
import { loadPreferences } from "../preferences";
import { PracticeSession, usePracticeSound } from "../Practice";
import { createPracticeSession } from "../practice-room";
import { useMobile } from "../use-mobile";
import { useMobileViewport } from "../use-mobile-viewport";
import { useMotion } from "../use-motion";
import { Confirmation } from "../Confirmation";

export default function MahjongPractice() {
  const [run, reset] = useState(0);
  const [preferences] = useState(loadPreferences);
  const audio = usePracticeSound(preferences.tableSound, preferences.soundVolume);
  const mobile = useMobile();
  useMobileViewport(mobile);
  const motion = useMotion(true);
  const session = useMemo(
    () =>
      createPracticeSession(
        configSchema.parse({
          kind: "scmj",
          humans: 1,
          ai: Array(3).fill({ difficulty: "easy" }),
          team: false,
          training: false,
        }),
      ),
    [run],
  );
  return (
    <div
      className={mobile ? "app-shell mobile-shell" : "app-shell"}
      data-mahjong-practice=""
    >
      <Confirmation />
      <PracticeSession
        key={run}
        audio={audio}
        initialSession={session}
        source={session.config}
        animationActive={motion}
        onReset={() => reset((r) => r + 1)}
        onClose={() => window.location.assign(window.location.pathname)}
      />
    </div>
  );
}
