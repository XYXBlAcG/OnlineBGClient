import type {
  MinerMineNode,
  MinerObject,
  MinerView,
} from "../../domain/miner/types";

export type GrabEvent = {
  kind: "grip" | "bank" | "haul" | "miss" | "thaw";
  seat: number;
  ore?: MinerObject;
  amount?: number;
  bonus?: number;
};

const liveNode = (view: MinerView): MinerMineNode | null =>
  view.phase === "live" && view.node?.scene === "mine" ? view.node : null;

// A player action and a clock step can be rendered together. Room
// versions count both, but only the mine clock indicates elapsed play.
export function adjacentGrabFrame(before: MinerView, after: MinerView) {
  const prev = liveNode(before);
  const next = liveNode(after);
  return (
    !!prev &&
    !!next &&
    prev.id === next.id &&
    after.tick >= before.tick &&
    after.tick <= before.tick + 1
  );
}

export function grabEvents(before: MinerView, after: MinerView): GrabEvent[] {
  if (!adjacentGrabFrame(before, after)) return [];
  const prev = before.node!;
  const next = after.node!;

  const events: GrabEvent[] = [];
  const action = after.lastAction;
  const fresh =
    action && action.id !== before.lastAction?.id ? action : undefined;
  const nextObjects = new Map(next.objects.map((ore) => [ore.id, ore]));
  const held = new Map<number, MinerObject>();
  for (const ore of prev.objects) {
    if (!ore.removed && ore.hookedBy !== null && !held.has(ore.hookedBy)) {
      held.set(ore.hookedBy, ore);
    }
  }

  for (
    let i = 0;
    i < Math.min(before.players.length, after.players.length);
    i++
  ) {
    const was = before.players[i];
    const now = after.players[i];
    const seat = now.seat;

    const bound = now.hook.targetId;
    if (bound && bound !== was.hook.targetId) {
      const ore = nextObjects.get(bound);
      if (ore && !ore.removed && ore.hookedBy === seat) {
        events.push({ kind: "grip", seat, ore });
      }
    }

    const prior = held.get(seat);
    const amount = now.score - was.score;
    if (prior && nextObjects.get(prior.id)?.removed && amount > 0) {
      const bank: GrabEvent = { kind: "bank", seat, ore: prior, amount };
      if (fresh?.actor === seat && fresh.kind === "relay" && fresh.bonus)
        bank.bonus = fresh.bonus;
      events.push(bank);
    }

    // A successful tug resets the beat while the current window is
    // still open. A natural beat rollover happens only after it closes.
    const beat = was.hook.nextBeatTick;
    if (
      beat > 0 &&
      now.hook.targetId !== null &&
      now.hook.targetId === was.hook.targetId &&
      now.hook.length < was.hook.length &&
      now.hook.nextBeatTick > beat &&
      after.tick <= beat + 1
    ) {
      events.push({ kind: "haul", seat });
    } else if (fresh?.kind === "haul" && fresh.actor === seat) {
      events.push({ kind: "miss", seat });
    }
  }

  if (fresh?.kind === "thaw") {
    for (const ore of prev.objects) {
      const current = nextObjects.get(ore.id);
      if (ore.frozen && current && !current.frozen)
        events.push({ kind: "thaw", seat: fresh.actor, ore: current });
    }
  }

  return events;
}
