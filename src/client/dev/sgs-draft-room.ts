import { HeroGuides } from "../../domain/hero-guide";
import { Room } from "../../domain/room";
import type { Action } from "../../domain/types";

// The fixed deal gives the human the first pick in both formats.
export function createDraftRoom(count: 2 | 5 = 2) {
  const room = new Room(
    "sgs-draft",
    {
      kind: "sgs",
      humans: 1,
      ai: Array.from({ length: count - 1 }, () => ({
        difficulty: "easy" as const,
      })),
      aiDelayMs: 0,
      team: false,
      training: false,
    },
    "audit-7",
  );
  const token = room.claim("你");
  room.setReady(token, true);
  room.start(token);
  const snapshot = room.snapshot(token);
  const guide = new HeroGuides();
  const choices = snapshot.candidates.flatMap(({ action }) => {
    if (action.type !== "sgs-hero") return [];
    const hero = guide.get(action.hero);
    // The five-seat deal makes the human lord. Show the opening total.
    return [count === 5 ? { ...hero, health: hero.health + 1 } : hero];
  });
  function choose(action: Action) {
    if (action.type !== "sgs-hero") throw new Error("请先选择武将");
    room.act(token, "draft", snapshot.version, action);
  }
  return { room, token, config: room.config, snapshot, choices, choose };
}
