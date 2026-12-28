import { useMemo, useState } from "react";
import type { KeyboardEvent, MouseEvent, PointerEvent } from "react";
import {
  catanHouseCandidates,
  catanHouseSpotsForIds,
  catanMapViewBox,
  catanTileOutlinePath,
  type CatanGeometryLike,
  type CatanMapLike,
} from "./geometry";
import type { Action, Candidate } from "../../domain/types";

export function CatanBuildOverlay({
  map,
  geometry,
  candidates,
  interactive,
  onAction,
}: {
  map: CatanMapLike;
  geometry: CatanGeometryLike;
  candidates: readonly Candidate[];
  interactive: boolean;
  onAction: (action: Action) => void;
}) {
  const [previewId, setPreviewId] = useState<number | null>(null);
  const houses = useMemo(
    () => catanHouseCandidates(candidates),
    [candidates],
  );
  const spots = useMemo(
    () => catanHouseSpotsForIds(houses.map((house) => house.id), map, geometry),
    [houses, map, geometry],
  );
  const activePreview = spots.some((spot) => spot.id === previewId)
    ? previewId
    : null;
  const preview = spots.find((spot) => spot.id === activePreview) ?? null;
  if (!interactive || houses.length === 0 || spots.length === 0) return null;
  const trigger = (id: number) => {
    if (!interactive) return;
    const candidate = houses.find((house) => house.id === id);
    if (candidate) onAction(candidate.action);
  };
  const activate = (id: number) => (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    trigger(id);
  };
  const keyActivate =
    (id: number) => (event: KeyboardEvent<SVGGElement>) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      event.stopPropagation();
      trigger(id);
    };
  const enter = (id: number) => (event: PointerEvent) => {
    if (event.pointerType === "mouse") setPreviewId(id);
  };
  return (
    <div className="ktd-build-overlay-layer" data-ktd-overlay="build">
      <svg
        className="ktd-build-overlay"
        viewBox={catanMapViewBox(map)}
        preserveAspectRatio="xMidYMid meet"
        aria-label="可修建村庄的交点"
      >
        {preview && (
          <g className="ktd-build-adjacent" aria-hidden="true">
            {preview.adjacent.map((tile) => (
              <path
                key={tile.tileIndex}
                d={catanTileOutlinePath(tile.x, tile.y)}
                className="ktd-build-adjacent-tile"
                data-tile-index={tile.tileIndex}
              />
            ))}
          </g>
        )}
        <g className="ktd-build-spots">
          {spots.map((spot) => (
            <g
              key={spot.id}
              className="ktd-build-spot"
              data-house-id={spot.id}
              data-tile-index={spot.tileIndex}
              data-preview={activePreview === spot.id ? "true" : undefined}
              role="button"
              tabIndex={0}
              aria-label={`在此修建村庄，合法交点 ${spot.id}`}
              onPointerEnter={enter(spot.id)}
              onPointerLeave={(event) => {
                if (event.pointerType === "mouse")
                  setPreviewId((current) =>
                    current === spot.id ? null : current,
                  );
              }}
              onPointerDown={(event) => {
                if (event.pointerType !== "mouse") setPreviewId(spot.id);
              }}
              onFocus={() => setPreviewId(spot.id)}
              onBlur={() =>
                setPreviewId((current) =>
                  current === spot.id ? null : current,
                )
              }
              onClick={activate(spot.id)}
              onKeyDown={keyActivate(spot.id)}
            >
              <circle
                className="ktd-build-spot-ring"
                cx={spot.x}
                cy={spot.y}
                r={58}
              />
              <circle
                className="ktd-build-spot-dot"
                cx={spot.x}
                cy={spot.y}
                r={30}
              />
              <path
                className="ktd-build-spot-roof"
                d="M0,-26L24,-4V18H-24V-4Z"
                transform={`translate(${spot.x} ${spot.y})`}
              />
            </g>
          ))}
        </g>
      </svg>
      <div className="ktd-build-legend" aria-hidden="true">
        点击亮点修建村庄
      </div>
    </div>
  );
}
