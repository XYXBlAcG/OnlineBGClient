import { createContext, useContext } from "react";
import type { Action, Candidate } from "../../domain/types";
import type { CatanGeometryLike, CatanMapLike } from "./geometry";

export interface CatanOverlayState {
  map: CatanMapLike;
  geometry: CatanGeometryLike;
  candidates: readonly Candidate[];
  interactive: boolean;
  onAction: (action: Action) => void;
}

export const CatanOverlayContext = createContext<CatanOverlayState | null>(
  null,
);

export function useCatanOverlay() {
  return useContext(CatanOverlayContext);
}
