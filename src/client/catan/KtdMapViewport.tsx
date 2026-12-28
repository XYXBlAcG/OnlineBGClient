import type { ComponentProps } from "react";
import { MapViewport } from "../MapViewport";
import { useCatanOverlay } from "./CatanOverlayContext";
import { CatanBuildOverlay } from "./CatanBuildOverlay";

export function KtdMapViewport(props: ComponentProps<typeof MapViewport>) {
  const overlay = useCatanOverlay();
  if (!overlay) return <MapViewport {...props} />;
  return (
    <MapViewport
      {...props}
      overlay={<CatanBuildOverlay {...overlay} />}
    />
  );
}
