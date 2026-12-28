import type { Action, Candidate } from "../../domain/types";

export interface CatanMapLike {
  box: number[];
  tiles: number[][];
  tileCount: number;
  xyToId: Map<string, number>;
}

export interface CatanGeometryLike {
  d3(pair: number[]): number[];
  Qp(pair: number[], side: number, map: CatanMapLike): number[][];
  sw(id: number, tiles: number[][]): number[];
}

export interface CatanHouseSpot {
  id: number;
  x: number;
  y: number;
  tileIndex: number;
  side: number;
  adjacent: CatanAdjacentTile[];
}

export interface CatanAdjacentTile {
  tileIndex: number;
  x: number;
  y: number;
}

type HouseAction = Action & {
  type: "ktd-action";
  move: { kind: string; building: string; id: number };
};

export function catanHouseCandidates(
  candidates: readonly Candidate[] | null | undefined,
): { id: number; action: Action }[] {
  const seen = new Set<number>();
  const out: { id: number; action: Action }[] = [];
  for (const candidate of candidates ?? []) {
    const action = candidate?.action as Partial<HouseAction> | undefined;
    if (
      !action ||
      action.type !== "ktd-action" ||
      action.move?.kind !== "build" ||
      action.move?.building !== "house" ||
      typeof action.move.id !== "number"
    )
      continue;
    const id = action.move.id;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id, action: action as unknown as Action });
  }
  return out;
}

export function catanAdjacentTileCenters(
  id: number,
  map: CatanMapLike,
  geometry: CatanGeometryLike,
): CatanAdjacentTile[] {
  const tileIndex = id >> 2;
  const pair = map.tiles?.[tileIndex];
  if (!pair || !map.xyToId) return [];
  const side = (id >> 1) & 1;
  const seen = new Set<number>();
  const out: CatanAdjacentTile[] = [];
  for (const adjacentPair of geometry.Qp(pair, side, map)) {
    const index = map.xyToId.get(`${adjacentPair[0]},${adjacentPair[1]}`);
    if (
      typeof index !== "number" ||
      index >= map.tileCount ||
      seen.has(index)
    )
      continue;
    const [x, y] = geometry.d3(adjacentPair);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    seen.add(index);
    out.push({ tileIndex: index, x, y });
  }
  return out;
}

export function catanHouseSpotsForIds(
  ids: readonly number[],
  map: CatanMapLike,
  geometry: CatanGeometryLike,
): CatanHouseSpot[] {
  const spots: CatanHouseSpot[] = [];
  const seen = new Set<number>();
  for (const id of ids) {
    if (!Number.isInteger(id) || seen.has(id)) continue;
    seen.add(id);
    const tileIndex = id >> 2;
    if (tileIndex >= map.tileCount || !map.tiles?.[tileIndex]) continue;
    const [x, y] = geometry.sw(id, map.tiles);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    spots.push({
      id,
      x,
      y,
      tileIndex,
      side: (id >> 1) & 1,
      adjacent: catanAdjacentTileCenters(id, map, geometry),
    });
  }
  return spots;
}

export function catanHouseSpots(
  candidates: readonly Candidate[] | null | undefined,
  map: CatanMapLike,
  geometry: CatanGeometryLike,
): CatanHouseSpot[] {
  return catanHouseSpotsForIds(
    catanHouseCandidates(candidates).map((house) => house.id),
    map,
    geometry,
  );
}

export function catanTileOutlinePath(x: number, y: number): string {
  return `M${x},${y - 202}L${x + 174.937},${y - 101}V${y + 101}L${x},${y + 202}L${x - 174.937},${y + 101}V${y - 101}Z`;
}

export function catanMapViewBox(map: CatanMapLike): string {
  return map.box.join(" ");
}
