import * as THREE from "three";
import { applyHdri } from "./assets";
import type { DioramaKind } from "./dioramaLayout";

export interface SceneDirectionalLightPreset {
  color: string;
  intensity: number;
  position: [number, number, number];
}

export interface SceneLightingPreset {
  exposure: number;
  hdriIntensity: number;
  backdrop: string;
  fog: { near: number; far: number };
  hemi: { sky: string; ground: string; intensity: number };
  key: SceneDirectionalLightPreset;
  fill: SceneDirectionalLightPreset;
  rim: SceneDirectionalLightPreset;
  shadow: {
    halfWidth: number;
    halfHeight: number;
    far: number;
    radius: number;
    normalBias: number;
    bias: number;
    sizes: Record<"high" | "balanced" | "performance", number>;
  };
}

export const SCENE_LIGHTING_PRESETS: Record<DioramaKind, SceneLightingPreset> = {
  checkers: {
    exposure: 1.0,
    hdriIntensity: 0.12,
    backdrop: "#0b332e",
    fog: { near: 27, far: 52 },
    hemi: { sky: "#fff3e2", ground: "#1c4f45", intensity: 0.35 },
    key: { color: "#fff2d8", intensity: 2.6, position: [-7.5, 15, 9] },
    fill: { color: "#8fc9ff", intensity: 0.16, position: [9, 7, -5] },
    rim: { color: "#ffd8a3", intensity: 0.5, position: [-8, 6, -10] },
    shadow: {
      halfWidth: 12.4,
      halfHeight: 12.4,
      far: 46,
      radius: 4.5,
      normalBias: 0.035,
      bias: -0.0004,
      sizes: { high: 2048, balanced: 1024, performance: 512 },
    },
  },
  flight: {
    exposure: 1.0,
    hdriIntensity: 0.12,
    backdrop: "#0c223c",
    fog: { near: 30, far: 58 },
    hemi: { sky: "#eaf3ff", ground: "#1a3a66", intensity: 0.34 },
    key: { color: "#fff1d8", intensity: 2.6, position: [-8, 16, 10] },
    fill: { color: "#8fbaff", intensity: 0.16, position: [10, 8, -6] },
    rim: { color: "#ffe1b3", intensity: 0.46, position: [-9, 6, -10] },
    shadow: {
      halfWidth: 14,
      halfHeight: 13.5,
      far: 50,
      radius: 4.5,
      normalBias: 0.035,
      bias: -0.0004,
      sizes: { high: 2048, balanced: 1024, performance: 512 },
    },
  },
};

export interface SceneLights {
  hemi: THREE.HemisphereLight;
  key: THREE.DirectionalLight;
  fill: THREE.DirectionalLight;
  rim: THREE.DirectionalLight;
}

function directional(preset: SceneDirectionalLightPreset) {
  const light = new THREE.DirectionalLight(preset.color, preset.intensity);
  light.position.set(...preset.position);
  return light;
}

export function createSceneLights(
  kind: DioramaKind,
  options: { shadowSize: number; castShadow?: boolean },
): SceneLights {
  const preset = SCENE_LIGHTING_PRESETS[kind];
  const hemi = new THREE.HemisphereLight(
    preset.hemi.sky,
    preset.hemi.ground,
    preset.hemi.intensity,
  );
  const key = directional(preset.key);
  key.target.position.set(0, 0, 0);
  key.castShadow = options.castShadow ?? true;
  key.shadow.mapSize.set(options.shadowSize, options.shadowSize);
  key.shadow.camera.left = -preset.shadow.halfWidth;
  key.shadow.camera.right = preset.shadow.halfWidth;
  key.shadow.camera.top = preset.shadow.halfHeight;
  key.shadow.camera.bottom = -preset.shadow.halfHeight;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = preset.shadow.far;
  key.shadow.normalBias = preset.shadow.normalBias;
  key.shadow.bias = preset.shadow.bias;
  key.shadow.radius = preset.shadow.radius;
  const fill = directional(preset.fill);
  const rim = directional(preset.rim);
  return { hemi, key, fill, rim };
}

export function applySceneEnvironment(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  kind: DioramaKind,
) {
  const preset = SCENE_LIGHTING_PRESETS[kind];
  renderer.toneMappingExposure = preset.exposure;
  return applyHdri(renderer, scene, "studio", {
    intensity: preset.hdriIntensity,
  });
}

export function applySceneBackdrop(scene: THREE.Scene, kind: DioramaKind) {
  const preset = SCENE_LIGHTING_PRESETS[kind];
  scene.background = new THREE.Color(preset.backdrop);
  scene.fog = new THREE.Fog(preset.backdrop, preset.fog.near, preset.fog.far);
}
