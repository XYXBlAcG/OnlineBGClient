export function healthChanges(
  previous: readonly number[] | undefined,
  current: readonly number[],
): { seat: number; delta: number }[] {
  if (previous === undefined) {
    return [];
  }

  const changes: { seat: number; delta: number }[] = [];
  const sharedLength = Math.min(previous.length, current.length);

  for (let seat = 0; seat < sharedLength; seat += 1) {
    const before = previous[seat];
    const after = current[seat];

    if (
      typeof before !== "number" ||
      typeof after !== "number" ||
      !Number.isFinite(before) ||
      !Number.isFinite(after)
    ) {
      continue;
    }

    const delta = after - before;
    if (delta !== 0) {
      changes.push({ seat, delta });
    }
  }

  return changes;
}
