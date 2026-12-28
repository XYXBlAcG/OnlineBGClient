import { describe, expect, it } from "vitest";
import { resolveSceneRenderer } from "../src/client/scene3d/environment";

const fine = { finePointer: true, width: 1280, webgl: true };
const phoneLandscape = { finePointer: false, width: 844, webgl: true };
const phonePortrait = { finePointer: false, width: 390, webgl: true };
const noWebgl = { finePointer: true, width: 1280, webgl: false };

describe("scene renderer selection", () => {
  it("keeps desktop tables in 3D and phones in 2D by default", () => {
    expect(resolveSceneRenderer("auto", false, fine)).toBe("3d");
    expect(resolveSceneRenderer("auto", false, phoneLandscape)).toBe("2d");
    expect(resolveSceneRenderer("auto", false, phonePortrait)).toBe("2d");
    expect(resolveSceneRenderer("auto", false, noWebgl)).toBe("2d");
  });

  it("lets 3D-first tables (pool, golf) opt into 3D on touch devices without changing the default", () => {
    const immersive = { minAutoWidth: 360, allowCoarseAuto: true };
    expect(resolveSceneRenderer("auto", false, phoneLandscape, immersive)).toBe("3d");
    expect(resolveSceneRenderer("auto", false, phonePortrait, immersive)).toBe("3d");
    expect(resolveSceneRenderer("auto", false, phonePortrait)).toBe("2d");
    expect(resolveSceneRenderer("3d", false, noWebgl, immersive)).toBe("2d");
    expect(resolveSceneRenderer("2d", false, fine, immersive)).toBe("2d");
    expect(resolveSceneRenderer("auto", true, fine, immersive)).toBe("2d");
  });
});
