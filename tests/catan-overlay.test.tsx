import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { UpstreamRuntime } from "../src/upstream/runtime";
import {
  catanAdjacentTileCenters,
  catanHouseCandidates,
  catanHouseSpots,
  catanHouseSpotsForIds,
  catanMapViewBox,
  catanTileOutlinePath,
  type CatanGeometryLike,
  type CatanMapLike,
} from "../src/client/catan/geometry";
import { CatanBuildOverlay } from "../src/client/catan/CatanBuildOverlay";
import type { Action, Candidate } from "../src/domain/types";

const runtime = new UpstreamRuntime();
const geometry = runtime.load(6912) as CatanGeometryLike;
const map = (runtime.load(9796).ZP as CatanMapLike[])[0];

function candidate(action: unknown): Candidate {
  return { action: action as Action, label: "测试" };
}

it("keeps only legal house build candidates and deduplicates them", () => {
  const house = {
    type: "ktd-action",
    move: { kind: "build", building: "house", id: 0 },
  };
  const houses = catanHouseCandidates([
    candidate(house),
    candidate(house),
    candidate({
      type: "ktd-action",
      move: { kind: "build", building: "road", id: 1 },
    }),
    candidate({ type: "ktd-action", move: { kind: "roll" } }),
    candidate({ type: "uno-play", card: 1 }),
  ]);
  expect(houses).toHaveLength(1);
  expect(houses[0].id).toBe(0);
  expect(catanHouseCandidates(null)).toEqual([]);
});

it("projects house intersections and adjacent tiles in map coordinates", () => {
  const candidates = [
    candidate({
      type: "ktd-action",
      move: { kind: "build", building: "house", id: 0 },
    }),
    candidate({
      type: "ktd-action",
      move: { kind: "build", building: "house", id: 72 },
    }),
  ];
  const spots = catanHouseSpots(candidates, map, geometry);
  expect(spots.map((spot) => spot.id)).toEqual([0, 72]);
  for (const spot of spots) {
    expect(Number.isFinite(spot.x)).toBe(true);
    expect(Number.isFinite(spot.y)).toBe(true);
    expect(spot.adjacent.length).toBeGreaterThanOrEqual(1);
    expect(spot.adjacent.length).toBeLessThanOrEqual(3);
    for (const tile of spot.adjacent) {
      expect(tile.tileIndex).toBeLessThan(map.tileCount);
      expect(Number.isFinite(tile.x)).toBe(true);
      expect(Number.isFinite(tile.y)).toBe(true);
    }
  }
  expect(spots[0].adjacent.length).toBe(2);
  expect(spots[1].adjacent.length).toBe(3);
  const direct = catanAdjacentTileCenters(72, map, geometry);
  expect(direct).toEqual(spots[1].adjacent);
  expect(catanHouseSpotsForIds([0, 0, 72], map, geometry)).toHaveLength(2);
  expect(catanTileOutlinePath(10, 20)).toContain("M10,-182");
  expect(catanMapViewBox(map)).toBe(map.box.join(" "));
});

it("renders a top-layer overlay only while house actions are interactive", () => {
  const candidates = [
    candidate({
      type: "ktd-action",
      move: { kind: "build", building: "house", id: 0 },
    }),
    candidate({
      type: "ktd-action",
      move: { kind: "build", building: "house", id: 72 },
    }),
  ];
  const html = renderToStaticMarkup(
    <CatanBuildOverlay
      map={map}
      geometry={geometry}
      candidates={candidates}
      interactive
      onAction={() => {}}
    />,
  );
  expect(html).toContain('data-ktd-overlay="build"');
  expect(html).toContain('data-house-id="0"');
  expect(html).toContain('data-house-id="72"');
  expect(html).toContain("ktd-build-overlay");
  expect(html).toContain("点击亮点修建村庄");
  expect(
    renderToStaticMarkup(
      <CatanBuildOverlay
        map={map}
        geometry={geometry}
        candidates={candidates}
        interactive={false}
        onAction={() => {}}
      />,
    ),
  ).toBe("");
  expect(
    renderToStaticMarkup(
      <CatanBuildOverlay
        map={map}
        geometry={geometry}
        candidates={[candidate({ type: "ktd-action", move: { kind: "roll" } })]}
        interactive
        onAction={() => {}}
      />,
    ),
  ).toBe("");
});

it("previews adjacent tiles on hover and dispatches house actions by click or keyboard", () => {
  const action = {
    type: "ktd-action",
    move: { kind: "build", building: "house", id: 72 },
  };
  const onAction = vi.fn();
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(
      <CatanBuildOverlay
        map={map}
        geometry={geometry}
        candidates={[candidate(action)]}
        interactive
        onAction={onAction}
      />,
    );
  });
  const spots = renderer.root.findAll(
    (node) => node.type === "g" && node.props["data-house-id"] === 72,
  );
  expect(spots).toHaveLength(1);
  expect(spots[0].props.tabIndex).toBe(0);
  act(() => {
    spots[0].props.onPointerEnter({ pointerType: "mouse" });
  });
  const adjacent = renderer.root.findAll(
    (node) =>
      node.type === "path" &&
      node.props.className === "ktd-build-adjacent-tile",
  );
  expect(adjacent).toHaveLength(3);
  act(() => {
    spots[0].props.onClick({
      preventDefault() {},
      stopPropagation() {},
    });
  });
  expect(onAction).toHaveBeenCalledTimes(1);
  expect(onAction.mock.calls[0][0]).toEqual(action);
  act(() => {
    spots[0].props.onKeyDown({
      key: "Enter",
      preventDefault() {},
      stopPropagation() {},
    });
  });
  expect(onAction).toHaveBeenCalledTimes(2);
  act(() => renderer.unmount());
});
