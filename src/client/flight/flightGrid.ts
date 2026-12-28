import { flightPlaneColorIndex } from "../../domain/flight";

export const FLIGHT_GRID_SIZE = 15;
export const FLIGHT_GRID_PITCH = 1;
export const FLIGHT_TILE_SIZE = 0.96;

export type FlightGridCell = readonly [col: number, row: number];
export type FlightRingTileKind = "start" | "jump" | "tip";

export interface FlightRingTile {
  index: number;
  col: number;
  row: number;
  color: number;
  kind: FlightRingTileKind;
}

// 52-cell track around the four arms of the cross, walking clockwise.
const TRACK: readonly FlightGridCell[] = (() => {
  const cells: FlightGridCell[] = [];
  for (let col = 1; col <= 5; col++) cells.push([col, 6]);
  for (let row = 5; row >= 0; row--) cells.push([6, row]);
  cells.push([7, 0]);
  for (let row = 0; row <= 5; row++) cells.push([8, row]);
  for (let col = 9; col <= 14; col++) cells.push([col, 6]);
  cells.push([14, 7]);
  for (let col = 14; col >= 9; col--) cells.push([col, 8]);
  for (let row = 9; row <= 14; row++) cells.push([8, row]);
  cells.push([7, 14]);
  for (let row = 14; row >= 9; row--) cells.push([6, row]);
  for (let col = 5; col >= 0; col--) cells.push([col, 8]);
  cells.push([0, 7]);
  cells.push([0, 6]);
  return cells;
})();

// Start squares are 13 cells apart, one next to each corner base.
export const FLIGHT_START_INDEX: readonly [number, number, number, number] = [
  39, 0, 13, 26,
];

export const FLIGHT_TRACK = TRACK;

export function flightTrackIndex(color: number, position: number): number {
  return (
    (((FLIGHT_START_INDEX[color % 4] ?? 0) + position - 1) % TRACK.length) +
    TRACK.length
  ) % TRACK.length;
}

export function flightGridCellWorld(
  col: number,
  row: number,
): [x: number, z: number] {
  const half = (FLIGHT_GRID_SIZE - 1) / 2;
  return [(col - half) * FLIGHT_GRID_PITCH, (row - half) * FLIGHT_GRID_PITCH];
}

export function flightGridRingCell(
  color: number,
  position: number,
): FlightGridCell {
  return TRACK[flightTrackIndex(color, position)]!;
}

export function flightGridLaneCell(
  color: number,
  position: number,
): FlightGridCell {
  const step = Math.min(4, Math.max(0, Math.round(position) - 52));
  switch (color % 4) {
    case 0:
      return [7, 13 - step];
    case 1:
      return [1 + step, 7];
    case 2:
      return [7, 1 + step];
    default:
      return [13 - step, 7];
  }
}

export function flightGridColorCell(
  color: number,
  position: number,
): FlightGridCell | null {
  if (position >= 1 && position <= 51)
    return flightGridRingCell(color, position);
  if (position >= 52 && position <= 56)
    return flightGridLaneCell(color, position);
  return null;
}

export function flightGridColorPoint(
  color: number,
  position: number,
): [x: number, z: number] | null {
  const cell = flightGridColorCell(color, position);
  return cell ? flightGridCellWorld(cell[0], cell[1]) : null;
}

// Every ring cell belongs to exactly one color: four start squares, the
// remaining own-color jump squares, then the four lane-mouth tip squares.
export const FLIGHT_RING_TILES: readonly FlightRingTile[] = (() => {
  const owners = new Map<number, { color: number; kind: FlightRingTileKind }>();
  for (let color = 0; color < 4; color++) {
    owners.set(flightTrackIndex(color, 1), { color, kind: "start" });
  }
  for (let color = 0; color < 4; color++) {
    for (let position = 3; position < 48; position += 4) {
      const index = flightTrackIndex(color, position);
      if (!owners.has(index)) owners.set(index, { color, kind: "jump" });
    }
  }
  for (let color = 0; color < 4; color++) {
    const index = flightTrackIndex(color, 51);
    if (!owners.has(index)) owners.set(index, { color, kind: "tip" });
  }
  return TRACK.map(([col, row], index) => {
    const owner = owners.get(index);
    if (!owner)
      throw new Error(`Flight track cell ${index} (${col},${row}) has no owner`);
    return { index, col, row, ...owner };
  });
})();

export function flightGridIsStartCell(
  color: number,
  col: number,
  row: number,
): boolean {
  const cell = flightGridRingCell(color, 1);
  return cell[0] === col && cell[1] === row;
}

export function flightGridIsTipCell(col: number, row: number): boolean {
  return FLIGHT_RING_TILES.some(
    (tile) => tile.kind === "tip" && tile.col === col && tile.row === row,
  );
}

// Base trays sit in the four 6×6 corners outside the cross track.
const BASE_GRID_CENTERS: readonly FlightGridCell[] = [
  [2.5, 11.5],
  [2.5, 2.5],
  [11.5, 2.5],
  [11.5, 11.5],
];
const BASE_SLOT_OFFSETS: readonly FlightGridCell[] = [
  [-0.84, -0.84],
  [0.84, -0.84],
  [-0.84, 0.84],
  [0.84, 0.84],
];

export function flightGridBaseCenter(color: number): [x: number, z: number] {
  const [col, row] = BASE_GRID_CENTERS[color % 4]!;
  return flightGridCellWorld(col, row);
}

export function flightGridBaseSlot(
  color: number,
  slot: number,
): [x: number, z: number] {
  const [cx, cz] = flightGridBaseCenter(color);
  const [ox, oz] = BASE_SLOT_OFFSETS[slot % 4]!;
  return [cx + ox, cz + oz];
}

export function flightGridBaseSlots(color: number): [number, number][] {
  return [0, 1, 2, 3].map((slot) => flightGridBaseSlot(color, slot));
}

// Upstream big-jump squares: relative 15 → 31 and 19 → 35 share each color.
export const FLIGHT_BIG_JUMPS: readonly [
  from: number,
  to: number,
  plane: number,
][] = [
  [15, 31, 0],
  [19, 35, 0],
  [15, 31, 1],
  [19, 35, 1],
  [15, 31, 2],
  [19, 35, 2],
  [15, 31, 3],
  [19, 35, 3],
];

export function flightGridBigJump(
  color: number,
  from: number,
): { from: FlightGridCell; to: FlightGridCell } | null {
  const pair = FLIGHT_BIG_JUMPS.find(
    ([start, , plane]) => plane === color % 4 && start === from,
  );
  if (!pair) return null;
  return {
    from: flightGridRingCell(color, pair[0]),
    to: flightGridRingCell(color, pair[1]),
  };
}

export function flightGridLaneTiles(): Array<{
  color: number;
  position: number;
  col: number;
  row: number;
}> {
  return [0, 1, 2, 3].flatMap((color) =>
    [52, 53, 54, 55, 56].map((position) => {
      const [col, row] = flightGridLaneCell(color, position);
      return { color, position, col, row };
    }),
  );
}

export function flightGridPlanePoint(
  plane: number,
  position: number,
  playerCount: number,
): { x: number; z: number } | null {
  const color = flightPlaneColorIndex(plane, playerCount);
  if (position <= 0) {
    const [x, z] = flightGridBaseSlot(color, plane % 4);
    return { x, z };
  }
  const point = flightGridColorPoint(color, position);
  return point ? { x: point[0], z: point[1] } : null;
}
