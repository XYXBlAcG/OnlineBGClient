import * as THREE from "three";
import { buildCourier, courierArt, squadronMark } from "./courierPlane";
import {
  flightPlaneColorIndex,
  type FlightMovePreview,
} from "../../domain/flight";
import type { FlightView } from "../../domain/types";
import { loadSceneModel } from "../scene3d/assets";
import type { Scene3dQuality } from "../scene3d/environment";
import { RendererHost } from "../scene3d/host";
import {
  SCENE_LIGHTING_PRESETS,
  applySceneEnvironment,
  createSceneLights,
} from "../scene3d/scenePresets";
import {
  PropBuilder,
  createToyKit,
  propMatrix,
  softDotTexture,
} from "../scene3d/propKit";
import { createFlightDiorama } from "../scene3d/flightDiorama";
import type { DioramaHandle } from "../scene3d/toyProps";
import { applyRepeat, feltTextures } from "../scene3d/textures";
import {
  FLIGHT_HINT_COLORS,
  FLIGHT_HINT_SLOTS,
  flightPreviewHintPlan,
} from "./flightHints";
import {
  FLIGHT_BIG_JUMPS,
  FLIGHT_RING_TILES,
  FLIGHT_TILE_SIZE,
  flightGridBaseCenter,
  flightGridBaseSlots,
  flightGridCellWorld,
  flightGridColorPoint,
  flightGridLaneCell,
  flightGridLaneTiles,
} from "./flightGrid";
import {
  alignTop,
  canvasTexture,
  clearGroup,
  disposeObject3D,
  extrudeXZ,
  fitFixedCamera,
  planarUV,
  projectToScreen,
  roundPolygonPoints,
  roundedRectPoints,
  seededRandom,
  shapeGeometryXZ,
  woodCanvasTexture,
} from "../scene3d/toyTable";

export interface FlightSceneStatus {
  phase: "loading" | "ready" | "error";
  message?: string;
}

export interface FlightOverlayPlane {
  plane: number;
  color: number;
  number: number;
  position: number;
  x: number;
  y: number;
  selectable: boolean;
  finished: boolean;
}

export interface FlightOverlayLanding {
  plane: number;
  x: number;
  y: number;
  active: boolean;
  preview: FlightMovePreview;
}

export interface FlightOverlayCheckpoint {
  position: number;
  x: number;
  y: number;
}

export interface FlightOverlayLayout {
  planes: FlightOverlayPlane[];
  landings: FlightOverlayLanding[];
  checkpoints: FlightOverlayCheckpoint[];
  finish: { x: number; y: number } | null;
}

export interface FlightPlaneAnimation {
  plane: number;
  route: number[];
  duration: number;
}

export interface FlightSceneState {
  view: FlightView;
  actor: number;
  playerCount: number;
  interactive: boolean;
  motion: boolean;
  selectablePlanes: Set<number>;
  previews: FlightMovePreview[];
  activePlane: number | null;
  finishOwner: number;
  animation: FlightPlaneAnimation[] | null;
  roll: { value: number; key: string } | null;
}

export interface FlightSceneOptions {
  quality?: Scene3dQuality;
  onStatus?: (status: FlightSceneStatus) => void;
  onOverlay?: (layout: FlightOverlayLayout) => void;
}

interface Palette {
  name: string;
  base: string;
  light: string;
  dark: string;
  side: string;
  cream: string;
}

const palettes: Palette[] = [
  { name: "蓝", base: "#007edd", light: "#9edaff", dark: "#0d408c", side: "#082a62", cream: "#ecf8ff" },
  { name: "绿", base: "#06a762", light: "#a6f0c0", dark: "#0c4e2c", side: "#08381e", cream: "#ecfff0" },
  { name: "红", base: "#ef3226", light: "#ffb69e", dark: "#7c1c1c", side: "#5a1214", cream: "#fff0e8" },
  { name: "黄", base: "#ffb600", light: "#ffeca0", dark: "#88560a", side: "#643e08", cream: "#fffae4" },
];

const COLOR_DIRECTIONS: [number, number][] = [
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 0],
];
const MAP_TOP = 0.055;
const TILE_TOP = 0.19;
const BASE_TRAY_TOP = 0.24;
const BASE_PAD_TOP = 0.283;
const HUB_TOP = 0.225;
const HUB_PAD_TOP = HUB_TOP;
const DIE_TRAY_TOP = 0.262;
const DIE_SIZE = 0.69;
const FELT_Y = -0.62;
const PLANE_SCALE = 0.78;
const FINISHED_SCALE = 0.24;
// Blender toy plane: 1.45 wingspan, wheels at y 0.071, nose along glTF +Z.
const TOY_PLANE_SCALE = 0.86;
const TOY_PLANE_Y = -0.061;
const TOY_PLANE_Z = -0.078;
const PLANE_UP = new THREE.Vector3(0, 1, 0);
const LANDING_TOKEN_Y = 0.36;
const FINISH_RADIUS = 1.78;
const FINISH_TOKEN_Y = HUB_PAD_TOP + 0.22;
const MAP_SIZE = 16.2;
const BOARD_FRAME_SIZE = 17.4;
const BOARD_BEZEL_SIZE = 16.76;
const BASE_TRAY_SIZE = 4.14;
const BASE_WELL_SIZE = 3.78;

interface LandingHintPulse {
  group: THREE.Group;
  kind: "weather" | "boost" | "shield" | "energy";
  baseY: number;
  initialRotation: number;
  phase: number;
  spin: number;
}

interface LandingPad {
  holder: THREE.Group;
  gem: THREE.Mesh;
  gemGlow: THREE.Sprite;
  gemY: number;
  glowOpacity: number;
  rings: THREE.Mesh[];
  hints: LandingHintPulse[];
  beacon?: THREE.Mesh;
  beaconGlow?: THREE.Sprite;
  beaconY: number;
  beaconGlowOpacity: number;
  base: number;
  phase: number;
  active: boolean;
  spin: number;
}

interface FinishBeacon {
  holder: THREE.Group;
  diamond: THREE.Mesh;
  glow: THREE.Sprite;
  y: number;
  glowOpacity: number;
}

const laneTiles = flightGridLaneTiles().map(({ color, position, col, row }) => {
  const [u, v] = flightGridCellWorld(col, row);
  const next =
    position < 56
      ? flightGridLaneCell(color, position + 1)
      : ([7, 7] as const);
  const [nu, nv] = flightGridCellWorld(next[0], next[1]);
  return { color, position, u, v, nu, nv };
});

const baseSlots = [0, 1, 2, 3].map((color) => flightGridBaseSlots(color));
const baseCenters = [0, 1, 2, 3].map((color) => flightGridBaseCenter(color));


function finishSlotPoint(plane: number, playerCount: number): [number, number] {
  const color = flightPlaneColorIndex(plane, playerCount);
  const slot = plane % 4;
  const [dx, dz] = COLOR_DIRECTIONS[color];
  const [px, pz] = [-dz, dx];
  const radial = slot < 2 ? 0.72 : 1.22;
  const lateral = slot % 2 === 0 ? -0.26 : 0.26;
  return [dx * radial + px * lateral, dz * radial + pz * lateral];
}

interface WorldPoint {
  x: number;
  z: number;
  surface: number;
}

function planeWorldPoint(
  plane: number,
  position: number,
  playerCount: number,
): WorldPoint {
  const color = flightPlaneColorIndex(plane, playerCount);
  if (position >= 57) {
    const [x, z] = finishSlotPoint(plane, playerCount);
    return { x, z, surface: HUB_PAD_TOP + 0.006 };
  }
  if (position <= 0) {
    const [x, z] = baseSlots[color]![plane % 4]!;
    return {
      x,
      z,
      surface: BASE_PAD_TOP + 0.006,
    };
  }
  const [x, z] = flightGridColorPoint(color, position) ?? [0, 0];
  return { x, z, surface: TILE_TOP + 0.006 };
}

function yawToward(dx: number, dz: number) {
  return Math.atan2(-dx, -dz);
}

function planeYaw(
  plane: number,
  position: number,
  playerCount: number,
): number {
  const current = planeWorldPoint(plane, position, playerCount);
  if (position <= 0 || position >= 57) {
    return yawToward(-current.x, -current.z);
  }
  const next = planeWorldPoint(plane, position + 1, playerCount);
  return yawToward(next.x - current.x, next.z - current.z);
}

export class FlightScene3D {
  private host3d?: RendererHost;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 0.1, 140);
  private board = new THREE.Group();
  private planeGroup = new THREE.Group();
  private highlightGroup = new THREE.Group();
  private previewGroup = new THREE.Group();
  private checkpointGroup = new THREE.Group();
  private markerGroup = new THREE.Group();
  private padPulses: LandingPad[] = [];
  private finishPulse?: FinishBeacon;
  private diorama?: DioramaHandle;
  private die?: THREE.Mesh;
  private width = 0;
  private height = 0;
  private quality: Scene3dQuality = "balanced";
  private status: FlightSceneStatus = { phase: "loading" };
  private state?: FlightSceneState;
  private lastView?: FlightView;
  private destroyed = false;

  private brassMat!: THREE.MeshStandardMaterial;
  private woodMat!: THREE.MeshPhysicalMaterial;
  private mapMat!: THREE.MeshPhysicalMaterial;
  private engineMat!: THREE.MeshStandardMaterial;
  private wheelMat!: THREE.MeshStandardMaterial;
  private glassMat!: THREE.MeshPhysicalMaterial;
  private creamMat!: THREE.MeshPhysicalMaterial;
  private navLightMat!: THREE.MeshBasicMaterial;
  private couriers = new Map<number, THREE.Group>();
  private planeTemplate?: THREE.Object3D;
  private planeTemplateKeep?: Set<unknown>;
  private bodyMats: THREE.MeshPhysicalMaterial[] = [];
  private wingMats: THREE.MeshPhysicalMaterial[] = [];
  private darkMats: THREE.MeshStandardMaterial[] = [];
  private planes = new Map<number, THREE.Group>();
  private planeCount = 0;
  private planeTargets = new Map<
    number,
    { position: THREE.Vector3; yaw: number; scale: number; surface: number }
  >();
  private planeAnims = new Map<
    number,
    {
      entry: THREE.Group;
      points: WorldPoint[];
      started: number;
      duration: number;
      finalPosition: THREE.Vector3;
      finalYaw: number;
      finalScale: number;
      lastYaw: number;
    }
  >();
  private highlightPulses: {
    mesh: THREE.Mesh;
    glow?: THREE.Sprite;
    glowOpacity: number;
    phase: number;
  }[] = [];
  private previewPulse?: THREE.Mesh;
  private checkpointPulses: {
    group: THREE.Group;
    gem: THREE.Mesh;
    glow: THREE.Sprite;
    ring: THREE.Mesh;
    glowOpacity: number;
    phase: number;
  }[] = [];
  private finishHighlight?: THREE.Mesh;
  private finishWorld?: { x: number; z: number; color: number };
  private dieAnim?: {
    started: number;
    duration: number;
    targetQuat: THREE.Quaternion;
    spinAxis: THREE.Vector3;
  };
  private lastRollKey = "";
  private lastRestDice = 0;

  private fuselageGeo = new THREE.CapsuleGeometry(0.125, 0.56, 8, 16);
  private noseGeo = new THREE.ConeGeometry(0.128, 0.2, 16);
  private tailGeo = new THREE.ConeGeometry(0.115, 0.3, 12);
  private canopyGeo = new THREE.SphereGeometry(0.09, 16, 12);
  private finGeo!: THREE.BufferGeometry;
  private tailplaneGeo!: THREE.BufferGeometry;
  private wingGeo!: THREE.BufferGeometry;
  private engineGeo = new THREE.CylinderGeometry(0.068, 0.078, 0.26, 16);
  private spinnerGeo = new THREE.ConeGeometry(0.06, 0.16, 14);
  private strutGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.16, 8);
  private wheelGeo = new THREE.TorusGeometry(0.062, 0.03, 8, 16);
  private tailWheelGeo = new THREE.TorusGeometry(0.037, 0.018, 8, 14);
  private haloGeo = new THREE.TorusGeometry(0.49, 0.054, 10, 36);
  private landingGeo = new THREE.TorusGeometry(0.42, 0.042, 8, 34);
  private beadGeo = new THREE.SphereGeometry(0.08, 12, 9);
  private octaGeo = new THREE.OctahedronGeometry(1, 0);
  private hintArrowGeo = (() => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.16);
    shape.lineTo(-0.105, 0.025);
    shape.lineTo(-0.042, 0.025);
    shape.lineTo(-0.042, -0.12);
    shape.lineTo(0.042, -0.12);
    shape.lineTo(0.042, 0.025);
    shape.lineTo(0.105, 0.025);
    shape.closePath();
    const geometry = new THREE.ShapeGeometry(shape);
    geometry.rotateX(Math.PI / 2);
    return geometry;
  })();
  private hintBladeGeo = (() => {
    const geometry = new THREE.CapsuleGeometry(0.026, 0.17, 4, 8);
    geometry.rotateX(Math.PI / 2);
    return geometry;
  })();
  private shieldShellGeo = new THREE.SphereGeometry(0.3, 20, 14);
  private shieldBandGeo = new THREE.TorusGeometry(0.31, 0.018, 8, 28);
  private markerKeep = new Set<unknown>([
    this.octaGeo,
    this.beadGeo,
    this.hintArrowGeo,
    this.hintBladeGeo,
    this.shieldShellGeo,
    this.shieldBandGeo,
    softDotTexture(),
  ]);

  constructor(
    private container: HTMLElement,
    private options: FlightSceneOptions = {},
  ) {
    this.quality = options.quality ?? "balanced";
    this.scene.background = new THREE.Color("#0c223c");
    this.scene.fog = new THREE.Fog("#0c223c", 30, 58);
    this.camera.position.set(0, 16, 12);
    this.scene.add(this.board);
    this.scene.add(this.markerGroup);
    this.board.add(
      this.highlightGroup,
      this.previewGroup,
      this.checkpointGroup,
      this.planeGroup,
    );
    this.preparePlaneGeometries();
    try {
      this.buildTable();
      this.buildDiorama();
      this.buildBoard();
      this.buildHub();
      this.buildPlaneMaterials();
      this.buildDie();
      this.buildLights();
      const host = new RendererHost(this.container, {
        quality: this.quality,
        scene: this.scene,
        camera: this.camera,
        antialias: true,
        alpha: false,
        post: this.quality !== "performance",
        postOptions: { bloom: false, sharpen: false },
        shadows: this.quality !== "performance",
        autoDegrade: true,
        onContextLost: () => this.fail(new Error("WebGL 上下文丢失")),
        onSizePending: () => this.report("loading", "等待 3D 画布尺寸"),
        onResize: (width, height) => {
          this.width = width;
          this.height = height;
          this.frameCamera();
          this.report("ready");
          if (this.state) this.syncMarkers(this.state);
          this.emitOverlay();
        },
        onError: (error) => this.fail(error),
      });
      this.host3d = host;
      host.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      host.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      void applySceneEnvironment(host.renderer, this.scene, "flight");
      host.resize();
      host.start(this.frame);
      if (!courierArt) void this.loadToyPlane();
    } catch (error) {
      this.fail(error);
    }
  }

  private report(phase: FlightSceneStatus["phase"], message?: string) {
    if (this.status.phase === phase && this.status.message === message) return;
    this.status = { phase, message };
    this.options.onStatus?.(this.status);
  }

  private fail(error: unknown) {
    if (this.destroyed) return;
    this.destroy();
    this.report(
      "error",
      error instanceof Error ? error.message : "3D 棋盘初始化失败",
    );
  }

  private preparePlaneGeometries() {
    this.fuselageGeo.rotateX(Math.PI / 2);
    this.noseGeo.rotateX(-Math.PI / 2);
    this.tailGeo.rotateX(Math.PI / 2);
    this.canopyGeo.scale(0.86, 0.72, 1.34);
    this.engineGeo.rotateX(Math.PI / 2);
    this.spinnerGeo.rotateX(-Math.PI / 2);
    this.wheelGeo.rotateY(Math.PI / 2);
    this.tailWheelGeo.rotateY(Math.PI / 2);
    this.haloGeo.rotateX(Math.PI / 2);
    this.landingGeo.rotateX(Math.PI / 2);

    const wingPoints = roundPolygonPoints(
      [
        [-0.63, 0.04],
        [-0.16, -0.2],
        [0.16, -0.2],
        [0.63, 0.04],
        [0.63, 0.2],
        [0.16, 0.28],
        [-0.16, 0.28],
        [-0.63, 0.2],
      ],
      0.045,
      3,
    );
    this.wingGeo = alignTop(
      extrudeXZ(wingPoints, {
        depth: 0.045,
        bevel: 0.016,
        bevelSize: 0.016,
        bevelThickness: 0.016,
        curveSegments: 3,
      }),
      0,
    );
    const tailPoints = roundPolygonPoints(
      [
        [-0.25, 0.05],
        [-0.07, -0.02],
        [0.07, -0.02],
        [0.25, 0.05],
        [0.25, 0.12],
        [0.07, 0.17],
        [-0.07, 0.17],
        [-0.25, 0.12],
      ],
      0.025,
      2,
    );
    this.tailplaneGeo = alignTop(
      extrudeXZ(tailPoints, {
        depth: 0.03,
        bevel: 0.012,
        bevelSize: 0.012,
        bevelThickness: 0.012,
        curveSegments: 3,
      }),
      0,
    );
    const finShape = new THREE.Shape();
    finShape.moveTo(0.04, 0);
    finShape.lineTo(0.34, 0);
    finShape.lineTo(0.34, 0.23);
    finShape.lineTo(0.2, 0.3);
    finShape.lineTo(0.11, 0.12);
    finShape.closePath();
    this.finGeo = new THREE.ExtrudeGeometry(finShape, {
      depth: 0.038,
      steps: 1,
      bevelEnabled: true,
      bevelSize: 0.01,
      bevelThickness: 0.01,
      bevelSegments: 2,
    });
    this.finGeo.rotateY(Math.PI / 2);
    this.finGeo.translate(-0.019, 0, 0);
    this.finGeo.computeBoundingBox();
  }

  private buildLights() {
    const preset = SCENE_LIGHTING_PRESETS.flight;
    const shadowSize =
      preset.shadow.sizes[this.quality];
    const lights = createSceneLights("flight", {
      shadowSize,
      castShadow: this.quality !== "performance",
    });
    // Raking light reveals the die-cut edges and the height of the planes.
    lights.key.position.set(-10, 13, -7);
    lights.key.shadow.normalBias = 0.012;
    lights.key.shadow.bias = -0.00016;
    lights.rim.position.set(7, 5, 8);
    this.scene.add(
      lights.hemi,
      lights.key,
      lights.key.target,
      lights.fill,
      lights.rim,
    );
  }

  private buildTable() {
    const felt = feltTextures(
      {
        base: "#1a3f69",
        accent: "#143357",
        dark: "#0c2545",
        light: "#2f5a86",
      },
      { seed: 73, roughness: 0.93, normalScale: 2.2 },
    );
    applyRepeat(felt.map, 10);
    applyRepeat(felt.normalMap, 10);
    applyRepeat(felt.roughnessMap, 10);
    const table = new THREE.Mesh(
      new THREE.PlaneGeometry(100, 100),
      new THREE.MeshStandardMaterial({
        map: felt.map,
        normalMap: felt.normalMap,
        normalScale: new THREE.Vector2(0.6, 0.6),
        roughnessMap: felt.roughnessMap,
        roughness: 1,
        metalness: 0,
        color: "#ffffff",
      }),
    );
    table.rotation.x = -Math.PI / 2;
    table.position.y = FELT_Y;
    table.receiveShadow = true;
    this.scene.add(table);
    // Soft pool of light on the felt so the table reads as lit from above.
    const poolCanvas = document.createElement("canvas");
    poolCanvas.width = 256;
    poolCanvas.height = 256;
    const poolContext = poolCanvas.getContext("2d");
    if (poolContext) {
      const gradient = poolContext.createRadialGradient(
        128,
        128,
        0,
        128,
        128,
        128,
      );
      gradient.addColorStop(0, "rgb(176 216 255 / 0.36)");
      gradient.addColorStop(0.42, "rgb(120 176 236 / 0.16)");
      gradient.addColorStop(0.75, "rgb(84 140 200 / 0.04)");
      gradient.addColorStop(1, "rgb(70 120 180 / 0)");
      poolContext.fillStyle = gradient;
      poolContext.fillRect(0, 0, 256, 256);
    }
    const poolMap = new THREE.CanvasTexture(poolCanvas);
    poolMap.colorSpace = THREE.SRGBColorSpace;
    const sheen = new THREE.Mesh(
      new THREE.PlaneGeometry(38, 38),
      new THREE.MeshBasicMaterial({
        map: poolMap,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    sheen.rotation.x = -Math.PI / 2;
    sheen.position.y = FELT_Y + 0.004;
    this.scene.add(sheen);
    const boardShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(19.2, 19.2),
      new THREE.MeshBasicMaterial({
        color: "#04101f",
        map: canvasTexture(256, 256, (context, width, height) => {
          const gradient = context.createRadialGradient(
            width / 2,
            height / 2,
            40,
            width / 2,
            height / 2,
            width / 2,
          );
          gradient.addColorStop(0, "rgb(0 0 0 / 0.92)");
          gradient.addColorStop(0.6, "rgb(0 0 0 / 0.78)");
          gradient.addColorStop(0.84, "rgb(0 0 0 / 0.36)");
          gradient.addColorStop(1, "rgb(0 0 0 / 0)");
          context.fillStyle = gradient;
          context.fillRect(0, 0, width, height);
        }),
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
      }),
    );
    boardShadow.rotation.x = -Math.PI / 2;
    boardShadow.position.y = FELT_Y + 0.006;
    this.scene.add(boardShadow);
  }

  private paintMapTexture() {
    const texture = canvasTexture(2048, 2048, (context, width, height) => {
      const random = seededRandom(20261217);

      // Warm ivory playing surface
      const gradient = context.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, "#f5ecd8");
      gradient.addColorStop(0.48, "#e7dfcc");
      gradient.addColorStop(1, "#d7cbb4");
      context.fillStyle = gradient;
      context.fillRect(0, 0, width, height);

      // Paper speckle and fibres
      for (let index = 0; index < 9000; index++) {
        const x = random() * width;
        const y = random() * height;
        const light = random() > 0.5;
        context.fillStyle = light
          ? `rgb(255 250 235 / ${(0.04 + random() * 0.06).toFixed(3)})`
          : `rgb(112 82 44 / ${(0.03 + random() * 0.05).toFixed(3)})`;
        context.fillRect(x, y, 1 + random() * 2.2, 1 + random() * 2.2);
      }
      context.lineWidth = 1.2;
      for (let index = 0; index < 1500; index++) {
        const x = random() * width;
        const y = random() * height;
        const length = 6 + random() * 22;
        const angle = random() * Math.PI;
        context.strokeStyle =
          random() > 0.5
            ? `rgb(255 246 226 / ${(0.04 + random() * 0.05).toFixed(3)})`
            : `rgb(110 80 44 / ${(0.04 + random() * 0.05).toFixed(3)})`;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
        context.stroke();
      }

      // Burned edges
      const burn = context.createRadialGradient(
        width / 2,
        height / 2,
        width * 0.36,
        width / 2,
        height / 2,
        width * 0.74,
      );
      burn.addColorStop(0, "rgb(92 62 28 / 0)");
      burn.addColorStop(0.68, "rgb(92 62 28 / 0.1)");
      burn.addColorStop(1, "rgb(70 46 20 / 0.44)");
      context.fillStyle = burn;
      context.fillRect(0, 0, width, height);

      // Printed double frame with corner blocks
      context.strokeStyle = "rgb(100 70 36 / 0.42)";
      context.lineWidth = 10;
      context.strokeRect(26, 26, width - 52, height - 52);
      context.strokeStyle = "rgb(100 70 36 / 0.55)";
      context.lineWidth = 3;
      context.strokeRect(48, 48, width - 96, height - 96);
      for (const [cx, cy] of [
        [96, 96],
        [width - 96, 96],
        [96, height - 96],
        [width - 96, height - 96],
      ]) {
        context.save();
        context.translate(cx, cy);
        context.rotate(Math.PI / 4);
        context.strokeStyle = "rgb(100 70 36 / 0.55)";
        context.lineWidth = 4;
        context.strokeRect(-22, -22, 44, 44);
        context.fillStyle = "rgb(100 70 36 / 0.5)";
        context.fillRect(-8, -8, 16, 16);
        context.restore();
      }
      // Subtle inner sheen along the top edge
      const sheen = context.createLinearGradient(0, 0, 0, height * 0.34);
      sheen.addColorStop(0, "rgb(255 250 232 / 0.16)");
      sheen.addColorStop(1, "rgb(255 250 232 / 0)");
      context.fillStyle = sheen;
      context.fillRect(0, 0, width, height * 0.34);
    });
    return texture;
  }

  private buildBoard() {
    this.brassMat = new THREE.MeshStandardMaterial({
      color: "#e8bd6c",
      metalness: 0.92,
      roughness: 0.26,
      envMapIntensity: 0.95,
    });
    this.woodMat = new THREE.MeshPhysicalMaterial({
      map: woodCanvasTexture(
        { base: "#864f2b", grain: "#4e2a16", light: "#ad7043" },
        { repeat: 0.055, seed: 37 },
      ),
      color: "#ffffff",
      roughness: 0.48,
      metalness: 0.04,
      clearcoat: 0.4,
      clearcoatRoughness: 0.26,
      envMapIntensity: 0.7,
    });
    const woodPoints = roundedRectPoints(
      0,
      0,
      BOARD_FRAME_SIZE,
      BOARD_FRAME_SIZE,
      1,
      7,
    );
    const woodGeo = extrudeXZ(woodPoints, {
      depth: 0.46,
      bevel: 0.08,
      bevelSize: 0.08,
      bevelThickness: 0.08,
      curveSegments: 5,
    });
    woodGeo.translate(0, FELT_Y - (woodGeo.boundingBox?.min.y ?? 0), 0);
    const wood = new THREE.Mesh(woodGeo, this.woodMat);
    wood.castShadow = true;
    wood.receiveShadow = true;
    this.board.add(wood);
    const bezelMat = new THREE.MeshPhysicalMaterial({
      color: "#143f6b",
      roughness: 0.32,
      metalness: 0.28,
      clearcoat: 0.58,
      clearcoatRoughness: 0.22,
      envMapIntensity: 0.85,
    });
    const bezel = new THREE.Mesh(
      alignTop(
        extrudeXZ(
          roundedRectPoints(
            0,
            0,
            BOARD_BEZEL_SIZE,
            BOARD_BEZEL_SIZE,
            0.88,
            7,
          ),
          {
            depth: 0.07,
            bevel: 0.03,
            bevelSize: 0.03,
            bevelThickness: 0.03,
            curveSegments: 5,
          },
        ),
        0.036,
      ),
      bezelMat,
    );
    bezel.castShadow = true;
    bezel.receiveShadow = true;
    this.board.add(bezel);

    const mapPoints = roundedRectPoints(0, 0, MAP_SIZE, MAP_SIZE, 0.76, 8);
    const mapGeo = shapeGeometryXZ(mapPoints, MAP_TOP);
    planarUV(mapGeo, MAP_SIZE, 0);
    this.mapMat = new THREE.MeshPhysicalMaterial({
      map: this.paintMapTexture(),
      roughness: 0.8,
      metalness: 0,
      clearcoat: 0.04,
      clearcoatRoughness: 0.52,
      envMapIntensity: 0.13,
    });
    const map = new THREE.Mesh(mapGeo, this.mapMat);
    map.receiveShadow = true;
    this.board.add(map);

    this.buildBases();
    this.buildTiles();
    this.buildShortcuts();
  }

  private buildBases() {
    const padGeo = new THREE.CylinderGeometry(0.64, 0.67, 0.035, 36);
    const ringGeo = new THREE.TorusGeometry(0.64, 0.026, 8, 36);
    ringGeo.rotateX(Math.PI / 2);
    baseCenters.forEach(([cx, cz], color) => {
      const palette = palettes[color];
      const trayMaterial = new THREE.MeshPhysicalMaterial({
        color: palette.base,
        roughness: 0.3,
        metalness: 0.2,
        clearcoat: 0.58,
        clearcoatRoughness: 0.22,
        envMapIntensity: 0.8,
      });
      const tray = new THREE.Mesh(
        alignTop(
          extrudeXZ(
            roundedRectPoints(cx, cz, BASE_TRAY_SIZE, BASE_TRAY_SIZE, 0.39, 6),
            {
              depth: 0.1,
              bevel: 0.05,
              bevelSize: 0.05,
              bevelThickness: 0.05,
              curveSegments: 4,
            },
          ),
          BASE_TRAY_TOP,
        ),
        trayMaterial,
      );
      tray.castShadow = true;
      tray.receiveShadow = true;
      this.board.add(tray);
      const well = new THREE.Mesh(
        alignTop(
          extrudeXZ(
            roundedRectPoints(cx, cz, BASE_WELL_SIZE, BASE_WELL_SIZE, 0.28, 6),
            {
              depth: 0.02,
              bevel: 0.014,
              bevelSize: 0.014,
              bevelThickness: 0.014,
              curveSegments: 4,
            },
          ),
          BASE_TRAY_TOP + 0.022,
        ),
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(palette.base).lerp(
            new THREE.Color(palette.dark),
            0.5,
          ),
          roughness: 0.52,
          metalness: 0.14,
          envMapIntensity: 0.28,
        }),
      );
      well.receiveShadow = true;
      this.board.add(well);
      if (courierArt) {
        const badge = new THREE.Mesh(
          extrudeXZ(new THREE.Shape(squadronMark(color)), { depth: 0.08, bevel: 0.015 }),
          this.brassMat,
        );
        badge.scale.setScalar(0.3);
        badge.position.set(cx, BASE_TRAY_TOP + 0.024, cz);
        this.board.add(badge);
      }
      const padMaterial = new THREE.MeshStandardMaterial({
        color: new THREE.Color(palette.cream).lerp(new THREE.Color("#d9c8a6"), 0.5),
        roughness: 0.42,
        metalness: 0.16,
        envMapIntensity: 0.45,
      });
      for (const [sx, sz] of baseSlots[color]) {
        const pad = new THREE.Mesh(padGeo, padMaterial);
        pad.position.set(sx, BASE_PAD_TOP - 0.0175, sz);
        pad.receiveShadow = true;
        this.board.add(pad);
        const ring = new THREE.Mesh(ringGeo, this.brassMat);
        ring.position.set(sx, BASE_PAD_TOP - 0.004, sz);
        this.board.add(ring);
      }
    });
  }

  private buildTiles() {
    const tileGeo = alignTop(
      extrudeXZ(
        roundedRectPoints(0, 0, FLIGHT_TILE_SIZE - 0.07, FLIGHT_TILE_SIZE - 0.07, 0.115, 4),
        {
          depth: 0.08,
          bevel: 0.036,
          curveSegments: 4,
        },
      ),
      TILE_TOP,
    );
    const tileMat = new THREE.MeshPhysicalMaterial({
      color: "#ffffff",
      roughness: 0.43,
      metalness: 0,
      clearcoat: 0.32,
      clearcoatRoughness: 0.46,
      envMapIntensity: 0.2,
    });
    // The outside bends are triangular pieces with their long edge facing out.
    const straight = FLIGHT_RING_TILES.filter(tile =>
      Math.max(Math.abs(tile.col - 7), Math.abs(tile.row - 7)) !== 7 || tile.kind === "tip",
    );
    const tiles = new THREE.InstancedMesh(tileGeo, tileMat, straight.length);
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    straight.forEach((tile, index) => {
      const [x, z] = flightGridCellWorld(tile.col, tile.row);
      matrix.makeTranslation(x, 0, z);
      tiles.setMatrixAt(index, matrix);
      tiles.setColorAt(index, color.set(palettes[tile.color].base));
    });
    tiles.instanceMatrix.needsUpdate = true;
    if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;
    tiles.receiveShadow = true;
    tiles.castShadow = true;
    this.board.add(tiles);

    const lanes = new THREE.InstancedMesh(tileGeo, tileMat, laneTiles.length);
    const enamel = new THREE.MeshStandardMaterial({ color: "#fffdf5", roughness: 0.35 });
    const marks = new PropBuilder(this.brassMat);
    const relief = { depth: 0.022, bevel: 0.008 };
    const pivot = extrudeXZ([
      [-0.095, 0.32], [0.095, 0.32], [0.095, 0.075], [0.22, 0.075],
      [0.22, 0.20], [0.42, -0.01], [0.22, -0.23], [0.22, -0.1],
      [-0.095, -0.1],
    ], relief);
    const jet = extrudeXZ([
      [0, -0.38], [0.064, -0.29], [0.064, -0.1], [0.34, 0.06],
      [0.34, 0.14], [0.064, 0.065], [0.045, 0.26], [0.15, 0.32],
      [0.15, 0.38], [0, 0.34], [-0.15, 0.38], [-0.15, 0.32],
      [-0.045, 0.26], [-0.064, 0.065], [-0.34, 0.14], [-0.34, 0.06],
      [-0.064, -0.1], [-0.064, -0.29],
    ], relief);
    const coat = palettes.map(palette => new THREE.MeshPhysicalMaterial({
      color: palette.base, roughness: 0.43, clearcoat: 0.32,
    }));
    for (const tile of FLIGHT_RING_TILES) {
      const [x, z] = flightGridCellWorld(tile.col, tile.row);
      if (tile.kind === "start") {
        const [nx, nz] = flightGridColorPoint(tile.color, 2)!;
        marks.add(jet, enamel, propMatrix(x, TILE_TOP, z, 0, yawToward(nx - x, nz - z)));
      } else if (tile.kind === "tip") {
        // From the outer track turn toward the matching home straight.
        marks.add(pivot, enamel, propMatrix(x, TILE_TOP, z, 0, yawToward(-z, x)));
      } else if (Math.max(Math.abs(x), Math.abs(z)) === 7) {
        const a = Math.sign(x) * 0.45, b = Math.sign(z) * 0.45;
        const wedge = extrudeXZ(roundPolygonPoints([[-a, -b], [a, -b], [-a, b]], 0.07),
          { depth: 0.08, bevel: 0.028 });
        marks.add(alignTop(wedge, TILE_TOP), coat[tile.color], propMatrix(x, 0, z));
      }
    }
    const crossing = new THREE.CylinderGeometry(0.285, 0.30, 0.03, 32);
    laneTiles.forEach((tile, index) => {
      matrix.makeTranslation(tile.u, 0, tile.v);
      lanes.setMatrixAt(index, matrix);
      lanes.setColorAt(index, color.set(palettes[tile.color].base));
      if (tile.position === 54)
        marks.add(crossing, enamel, propMatrix(tile.u, TILE_TOP + 0.008, tile.v));
    });
    lanes.receiveShadow = true;
    lanes.castShadow = true;
    this.board.add(lanes, marks.finish());
  }

  private buildShortcuts() {
    // Double chevrons in the open strip between each runway and the cross.
    // They stand proud of the board and never cover playable tiles.
    const geometry = extrudeXZ([
      [-0.31, 0.15], [0, -0.14], [0.31, 0.15],
      [0.31, -0.025], [0, -0.31], [-0.31, -0.025],
    ], { depth: 0.04, bevel: 0.012 });
    const arrows = new THREE.InstancedMesh(geometry,
      new THREE.MeshStandardMaterial({ roughness: 0.42 }), FLIGHT_BIG_JUMPS.length * 2);
    FLIGHT_BIG_JUMPS.forEach(([from, to, team], index) => {
      const [sx, sz] = flightGridColorPoint(team, from)!;
      const [tx, tz] = flightGridColorPoint(team, to)!;
      const horizontal = Math.abs(tx - sx) > Math.abs(tz - sz);
      const dx = horizontal ? Math.sign(tx - sx) : 0;
      const dz = horizontal ? 0 : Math.sign(tz - sz);
      const x = Math.sign(sx + tx) * (horizontal ? 3.45 : 1.96);
      const z = Math.sign(sz + tz) * (horizontal ? 1.96 : 3.45);
      for (const slot of [0, 1]) {
        const distance = (slot - 0.5) * 0.345;
        const i = index * 2 + slot;
        arrows.setMatrixAt(i, propMatrix(x + distance * dx, MAP_TOP, z + distance * dz, 0, yawToward(dx, dz)));
        arrows.setColorAt(i, new THREE.Color(palettes[team].base));
      }
    });
    arrows.castShadow = true;
    this.board.add(arrows);
  }

  private buildHub() {
    const baseMat = new THREE.MeshPhysicalMaterial({
      color: "#0f355f",
      roughness: 0.4,
      metalness: 0.24,
      clearcoat: 0.3,
      clearcoatRoughness: 0.36,
      envMapIntensity: 0.45,
    });
    const plinth = alignTop(extrudeXZ(
      roundedRectPoints(0, 0, 2.84, 2.84, 0.11),
      { depth: 0.083, bevel: 0.036 },
    ), HUB_TOP - 0.05);
    this.board.add(new THREE.Mesh(plinth, baseMat));
    const quadrant = alignTop(extrudeXZ(roundPolygonPoints(
      [[0, 0.05], [-1.34, 1.39], [1.34, 1.39]], 0.032),
      { depth: 0.04, bevel: 0.014 },
    ), HUB_TOP);
    const sectors = new THREE.InstancedMesh(quadrant, new THREE.MeshPhysicalMaterial({
      roughness: 0.45, clearcoat: 0.32,
    }), 4);
    COLOR_DIRECTIONS.forEach(([dx, dz], color) => {
      sectors.setMatrixAt(color, new THREE.Matrix4().makeRotationY(Math.atan2(dx, dz)));
      sectors.setColorAt(color, new THREE.Color(palettes[color].base));
    });
    sectors.receiveShadow = true;
    this.board.add(sectors);

    const tray = new THREE.Mesh(
      new THREE.CylinderGeometry(0.48, 0.5, 0.055, 32),
      new THREE.MeshPhysicalMaterial({
        color: "#0c2d4f",
        roughness: 0.42,
        metalness: 0.22,
        clearcoat: 0.22,
        clearcoatRoughness: 0.44,
        envMapIntensity: 0.38,
      }),
    );
    tray.position.y = DIE_TRAY_TOP - 0.0275;
    tray.receiveShadow = true;
    this.board.add(tray);
    const trayRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.024, 8, 36),
      this.brassMat,
    );
    trayRing.rotation.x = Math.PI / 2;
    trayRing.position.y = DIE_TRAY_TOP + 0.005;
    this.board.add(trayRing);
  }

  private buildPlaneMaterials() {
    this.engineMat = new THREE.MeshStandardMaterial({
      color: "#d0c6b0",
      metalness: 0.78,
      roughness: 0.3,
      envMapIntensity: 0.9,
    });
    this.wheelMat = new THREE.MeshStandardMaterial({
      color: "#1a2028",
      roughness: 0.72,
      metalness: 0.05,
    });
    this.glassMat = new THREE.MeshPhysicalMaterial({
      color: "#12395e",
      roughness: 0.1,
      metalness: 0.35,
      clearcoat: 0.85,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1,
    });
    this.creamMat = new THREE.MeshPhysicalMaterial({
      color: "#f1e5cc",
      roughness: 0.32,
      metalness: 0.18,
      clearcoat: 0.62,
      clearcoatRoughness: 0.2,
      envMapIntensity: 0.85,
    });
    this.navLightMat = new THREE.MeshBasicMaterial({
      color: "#ffb86b",
      toneMapped: false,
    });
    for (const palette of palettes) {
      this.bodyMats.push(
        new THREE.MeshPhysicalMaterial({
          color: palette.base,
          roughness: 0.22,
          metalness: 0.12,
          clearcoat: 0.8,
          clearcoatRoughness: 0.12,
          envMapIntensity: 0.95,
        }),
      );
      this.wingMats.push(
        new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(palette.base).lerp(
            new THREE.Color("#ffffff"),
            0.14,
          ),
          roughness: 0.24,
          metalness: 0.1,
          clearcoat: 0.75,
          clearcoatRoughness: 0.14,
          envMapIntensity: 0.9,
        }),
      );
      this.darkMats.push(
        new THREE.MeshStandardMaterial({
          color: palette.dark,
          roughness: 0.34,
          metalness: 0.3,
          envMapIntensity: 0.75,
        }),
      );
    }
  }

  private createPlane(plane: number, color: number) {
    const group = new THREE.Group();
    group.userData.plane = plane;
    group.userData.color = color;
    this.fillPlaneVisual(group, color);
    this.planeGroup.add(group);
    return group;
  }

  private fillPlaneVisual(group: THREE.Group, color: number) {
    clearGroup(group, false);
    if (courierArt) {
      const serial = group.userData.plane % 4;
      const key = color * 4 + serial;
      let template = this.couriers.get(key);
      if (!template) {
        template = buildCourier(color, palettes[color].base, serial + 1);
        this.couriers.set(key, template);
      }
      const model = template.clone();
      model.scale.setScalar(0.99);
      model.rotation.y = Math.PI;
      model.position.set(0, -0.07, -0.065);
      group.add(model);
      group.userData.rotor = model.getObjectByName("Propeller");
      return;
    }
    if (this.planeTemplate) {
      const model = this.toyPlaneVisual(color);
      if (model) {
        group.add(model);
        return;
      }
    }
    const body = this.bodyMats[color];
    const wing = this.wingMats[color];
    const dark = this.darkMats[color];
    const builder = new PropBuilder(this.wheelMat);
    const at = (
      x: number,
      y: number,
      z: number,
      scale = 1,
    ) => propMatrix(x, y, z, 0, 0, 0, scale);
    builder.add(this.fuselageGeo, body, at(0, 0.27, 0.02));
    builder.add(this.noseGeo, body, at(0, 0.27, -0.5));
    builder.add(this.noseGeo, this.creamMat, at(0, 0.27, -0.585, 0.62));
    builder.add(this.tailGeo, body, at(0, 0.27, 0.56));
    builder.add(this.canopyGeo, this.glassMat, at(0, 0.372, -0.15), {
      cast: false,
    });
    builder.add(this.wingGeo, wing, at(0, 0.348, -0.01));
    builder.add(this.tailplaneGeo, wing, at(0, 0.34, 0.5));
    builder.add(this.finGeo, body, at(0, 0.36, 0.6));
    for (const side of [-1, 1]) {
      builder.add(this.engineGeo, this.engineMat, at(side * 0.27, 0.205, -0.04));
      builder.add(
        this.spinnerGeo,
        dark,
        at(side * 0.27, 0.205, -0.16, 0.82),
        { cast: false },
      );
      builder.add(
        this.strutGeo,
        this.engineMat,
        at(side * 0.23, 0.16, -0.02),
        { cast: false },
      );
      builder.add(this.wheelGeo, this.wheelMat, at(side * 0.23, 0.092, -0.02));
    }
    builder.add(this.tailWheelGeo, this.wheelMat, at(0, 0.055, 0.5, 0.8), {
      cast: false,
    });
    builder.add(this.strutGeo, this.engineMat, at(0, 0.14, 0.48, 0.7), {
      cast: false,
    });
    group.add(builder.finish());
  }

  private toyPlaneVisual(color: number) {
    if (!this.planeTemplate) return undefined;
    const materials: Record<string, THREE.Material> = {
      M_PlanePaint: this.bodyMats[color],
      M_PlaneCream: this.wingMats[color],
      M_MetalBrass: this.engineMat,
      M_GlassCanopy: this.glassMat,
      M_Rubber: this.wheelMat,
      M_NavLight: this.navLightMat,
    };
    const inner = this.planeTemplate.clone(true);
    inner.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const source = Array.isArray(object.material)
        ? object.material[0]
        : object.material;
      const target = materials[source?.name ?? ""];
      if (target) object.material = target;
      object.castShadow = true;
      object.receiveShadow = false;
    });
    inner.scale.setScalar(TOY_PLANE_SCALE);
    inner.rotation.y = Math.PI;
    inner.position.set(0, TOY_PLANE_Y, TOY_PLANE_Z);
    const wrapper = new THREE.Group();
    wrapper.add(inner);
    return wrapper;
  }

  private async loadToyPlane() {
    try {
      const model = await loadSceneModel("plane");
      if (this.destroyed) return;
      this.planeTemplate = model;
      const keep = new Set<unknown>();
      model.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        keep.add(object.geometry);
        const list = Array.isArray(object.material)
          ? object.material
          : [object.material];
        for (const material of list) {
          if (!material) continue;
          keep.add(material);
          for (const value of Object.values(
            material as unknown as Record<string, unknown>,
          )) {
            if (value instanceof THREE.Texture) keep.add(value);
          }
        }
      });
      this.planeTemplateKeep = keep;
      for (const [plane, group] of this.planes) {
        this.fillPlaneVisual(group, group.userData.color ?? plane % 4);
      }
    } catch {
      // procedural plane stays in place if the glb fails to load
    }
  }

  private buildDiorama() {
    const kit = createToyKit();
    this.diorama = createFlightDiorama(kit);
    this.diorama.group.position.y = FELT_Y;
    this.scene.add(this.diorama.group);
  }

  private buildDie() {
    const pips: Record<number, [number, number][]> = {
      1: [[0.5, 0.5]],
      2: [
        [0.28, 0.28],
        [0.72, 0.72],
      ],
      3: [
        [0.26, 0.26],
        [0.5, 0.5],
        [0.74, 0.74],
      ],
      4: [
        [0.27, 0.27],
        [0.73, 0.27],
        [0.27, 0.73],
        [0.73, 0.73],
      ],
      5: [
        [0.26, 0.26],
        [0.74, 0.26],
        [0.5, 0.5],
        [0.26, 0.74],
        [0.74, 0.74],
      ],
      6: [
        [0.29, 0.24],
        [0.71, 0.24],
        [0.29, 0.5],
        [0.71, 0.5],
        [0.29, 0.76],
        [0.71, 0.76],
      ],
    };
    const materials = [1, 6, 2, 5, 3, 4].map((value) => {
      const texture = canvasTexture(256, 256, (context, width, height) => {
        const background = context.createLinearGradient(0, 0, width, height);
        background.addColorStop(0, "#f8eed7");
        background.addColorStop(0.55, "#efe0c0");
        background.addColorStop(1, "#dfcba3");
        context.fillStyle = background;
        context.fillRect(0, 0, width, height);
        context.strokeStyle = "rgb(255 252 242 / 0.6)";
        context.lineWidth = 10;
        context.strokeRect(6, 6, width - 12, height - 12);
        context.strokeStyle = "rgb(128 96 54 / 0.32)";
        context.lineWidth = 4;
        context.strokeRect(22, 22, width - 44, height - 44);
        const red = value === 1 || value === 4;
        const pipRadius = 28;
        for (const [x, y] of pips[value]) {
          const cx = x * width;
          const cy = y * height;
          context.beginPath();
          context.arc(cx, cy, pipRadius + 3, 0, Math.PI * 2);
          context.fillStyle = "rgb(92 62 28 / 0.3)";
          context.fill();
          const gradient = context.createRadialGradient(
            cx - pipRadius * 0.28,
            cy - pipRadius * 0.32,
            pipRadius * 0.12,
            cx,
            cy,
            pipRadius * 1.04,
          );
          gradient.addColorStop(0, red ? "#f26a55" : "#4c7cab");
          gradient.addColorStop(0.5, red ? "#c2271c" : "#1e4266");
          gradient.addColorStop(1, red ? "#7c130e" : "#0a1f36");
          context.fillStyle = gradient;
          context.beginPath();
          context.arc(cx, cy, pipRadius, 0, Math.PI * 2);
          context.fill();
          context.strokeStyle = red
            ? "rgb(96 18 12 / 0.55)"
            : "rgb(7 18 32 / 0.6)";
          context.lineWidth = 3;
          context.beginPath();
          context.arc(cx, cy, pipRadius - 1.5, 0, Math.PI * 2);
          context.stroke();
        }
      });
      return new THREE.MeshPhysicalMaterial({
        map: texture,
        roughness: 0.48,
        metalness: 0.02,
        clearcoat: 0.22,
        clearcoatRoughness: 0.38,
        envMapIntensity: 0.38,
      });
    });
    const die = new THREE.Mesh(
      new THREE.BoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE),
      materials,
    );
    die.castShadow = true;
    die.receiveShadow = true;
    die.position.set(0, DIE_TRAY_TOP + DIE_SIZE / 2 + 0.004, 0);
    die.quaternion.copy(this.dieQuaternion(1));
    this.board.add(die);
    this.die = die;
  }

  private dieQuaternion(value: number) {
    const normals: Record<number, THREE.Vector3> = {
      1: new THREE.Vector3(1, 0, 0),
      6: new THREE.Vector3(-1, 0, 0),
      2: new THREE.Vector3(0, 1, 0),
      5: new THREE.Vector3(0, -1, 0),
      3: new THREE.Vector3(0, 0, 1),
      4: new THREE.Vector3(0, 0, -1),
    };
    const face = new THREE.Quaternion().setFromUnitVectors(
      normals[value] ?? normals[1],
      PLANE_UP,
    );
    const yaw = new THREE.Quaternion().setFromAxisAngle(
      PLANE_UP,
      0.35 + value * 1.17,
    );
    return yaw.multiply(face);
  }

  private startDieRoll(value: number) {
    if (!this.die) return;
    this.dieAnim = {
      started: performance.now(),
      duration: 760,
      targetQuat: this.dieQuaternion(value),
      spinAxis: new THREE.Vector3(1, 0.62, 0.38).normalize(),
    };
    this.lastRestDice = value;
  }

  update(state: FlightSceneState) {
    if (this.destroyed) return;
    const viewChanged = this.lastView !== state.view;
    this.lastView = state.view;
    this.state = state;
    const { view, playerCount } = state;
    if (this.planeCount !== playerCount * 4) {
      clearGroup(this.planeGroup, false);
      this.planes.clear();
      this.planeAnims.clear();
      this.planeCount = playerCount * 4;
      for (let plane = 0; plane < this.planeCount; plane++) {
        const color = flightPlaneColorIndex(plane, playerCount);
        const group = this.createPlane(plane, color);
        this.planes.set(plane, group);
      }
    }
    this.syncPlaneTargets(state);
    this.syncHighlights(state);
    this.syncPreview(state);
    this.syncCheckpoints(state);
    this.syncMarkers(state);
    if (state.animation?.length) {
      this.startPlaneAnimations(state.animation, state);
    } else if (this.planeAnims.size && viewChanged) {
      for (const [plane, anim] of [...this.planeAnims]) {
        const target = this.planeTargets.get(plane);
        if (
          !target ||
          target.position.distanceTo(anim.finalPosition) > 0.25
        ) {
          this.planeAnims.delete(plane);
          anim.entry.visible = true;
        }
      }
    }
    if (state.roll && state.roll.key !== this.lastRollKey) {
      this.lastRollKey = state.roll.key;
      this.startDieRoll(state.roll.value);
    } else if (!state.roll) {
      if (view.lastDice > 0 && this.lastRestDice !== view.lastDice) {
        this.lastRestDice = view.lastDice;
        this.die?.quaternion.copy(this.dieQuaternion(view.lastDice));
      } else if (view.lastDice <= 0) {
        this.lastRestDice = 0;
      }
    }
    this.scene.updateMatrixWorld(true);
    this.emitOverlay();
  }

  private syncPlaneTargets(state: FlightSceneState) {
    const { view, playerCount } = state;
    for (let plane = 0; plane < view.planePositionList.length; plane++) {
      const position = view.planePositionList[plane] ?? 0;
      const point = planeWorldPoint(plane, position, playerCount);
      const finished = position >= 57;
      const yaw = planeYaw(plane, position, playerCount);
      const target = {
        position: new THREE.Vector3(point.x, point.surface, point.z),
        yaw,
        scale: finished ? FINISHED_SCALE : position <= 0 ? 0.92 : PLANE_SCALE,
        surface: point.surface,
      };
      this.planeTargets.set(plane, target);
      const group = this.planes.get(plane);
      if (!group) continue;
      if (!group.userData.initialized) {
        group.userData.initialized = true;
        group.position.copy(target.position);
        group.rotation.y = target.yaw;
        group.scale.setScalar(target.scale);
      }
    }
  }

  private syncHighlights(state: FlightSceneState) {
    clearGroup(
      this.highlightGroup,
      true,
      new Set<unknown>([this.haloGeo, softDotTexture()]),
    );
    this.highlightPulses = [];
    if (!state.interactive) return;
    const { view, playerCount } = state;
    for (const plane of state.selectablePlanes) {
      const position = view.planePositionList[plane] ?? 0;
      const point = planeWorldPoint(plane, position, playerCount);
      const color = flightPlaneColorIndex(plane, playerCount);
      const palette = palettes[color];
      const active = state.activePlane === plane;
      const mesh = new THREE.Mesh(
        this.haloGeo,
        new THREE.MeshStandardMaterial({
          color: active ? "#ffe495" : palette.dark,
          emissive: active ? "#f58913" : palette.base,
          emissiveIntensity: active ? 0.75 : 0.24,
          metalness: 0.22,
          roughness: 0.32,
        }),
      );
      mesh.position.set(point.x, point.surface + 0.045, point.z);
      mesh.scale.setScalar(active ? 1.18 : 1);
      mesh.renderOrder = 3;
      this.highlightGroup.add(mesh);
      let glow: THREE.Sprite | undefined;
      if (active) {
        glow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: softDotTexture(),
            color: new THREE.Color(palette.light),
            transparent: true,
            opacity: 0.5,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            depthTest: false,
            toneMapped: false,
          }),
        );
        glow.position.set(point.x, point.surface + 0.14, point.z);
        glow.scale.set(1.5, 1.5, 1);
        glow.renderOrder = 2;
        this.highlightGroup.add(glow);
      }
      this.highlightPulses.push({
        mesh,
        glow,
        glowOpacity: 0.5,
        phase: plane * 0.8,
      });
    }
  }

  private syncPreview(state: FlightSceneState) {
    clearGroup(
      this.previewGroup,
      true,
      new Set<unknown>([this.landingGeo, this.beadGeo]),
    );
    this.previewPulse = undefined;
    if (!state.interactive) return;
    for (const preview of state.previews) {
      const active = state.activePlane === preview.plane;
      const startPoint = planeWorldPoint(
        preview.plane,
        preview.from,
        state.playerCount,
      );
      const endPoint = planeWorldPoint(
        preview.plane,
        preview.to,
        state.playerCount,
      );
      const palette =
        palettes[flightPlaneColorIndex(preview.plane, state.playerCount)];
      const start = new THREE.Vector3(
        startPoint.x,
        startPoint.surface + 0.34,
        startPoint.z,
      );
      const end = new THREE.Vector3(
        endPoint.x,
        endPoint.surface + 0.16,
        endPoint.z,
      );
      const distance = start.distanceTo(end);
      if (distance < 0.05) continue;
      const lift =
        Math.min(1.7, 0.55 + distance * 0.18) + (preview.jumped ? 0.2 : 0);
      const control = start.clone().add(end).multiplyScalar(0.5);
      control.y += lift;
      const curve = new THREE.QuadraticBezierCurve3(start, control, end);
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(
          curve,
          active ? 40 : 28,
          courierArt && active ? 0.038 : active ? 0.026 : 0.017,
          6,
          false,
        ),
        new THREE.MeshBasicMaterial({
          color: courierArt && active ? "#ffefae" : palette.light,
          transparent: true,
          opacity: courierArt ? (active ? 1 : state.activePlane == null ? 0.55 : 0.2) : active ? 0.62 : 0.4,
          toneMapped: false,
          depthWrite: false,
          depthTest: true,
        }),
      );
      if (courierArt && active) {
        const outline = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 40, 0.072, 6, false),
          new THREE.MeshBasicMaterial({
            color: palette.side,
            transparent: true,
            opacity: 0.83,
            depthWrite: false,
            depthTest: true,
            toneMapped: false,
          }),
        );
        outline.renderOrder = 8;
        this.previewGroup.add(outline);
      }
      tube.renderOrder = active ? 9 : 8;
      this.previewGroup.add(tube);
      const count = active
        ? Math.max(5, Math.min(70, Math.round(curve.getLength() / 0.42)))
        : Math.max(3, Math.min(20, Math.round(curve.getLength() / 1.05)));
      const beads = new THREE.InstancedMesh(
        this.beadGeo,
        new THREE.MeshBasicMaterial({
          color: active
            ? new THREE.Color(1.55, 1.38, 0.95)
            : new THREE.Color(palette.light),
          toneMapped: false,
          transparent: true,
          opacity: courierArt && !active && state.activePlane != null ? 0.28 : active ? 0.98 : 0.76,
          depthTest: true,
        }),
        count,
      );
      const matrix = new THREE.Matrix4();
      const point = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const beadScale = new THREE.Vector3().setScalar(active ? 1 : 0.72);
      for (let index = 0; index < count; index++) {
        curve.getPointAt((index + 0.5) / count, point);
        point.y += 0.01;
        matrix.compose(point, quat, beadScale);
        beads.setMatrixAt(index, matrix);
      }
      beads.instanceMatrix.needsUpdate = true;
      beads.renderOrder = active ? 10 : 9;
      this.previewGroup.add(beads);
      if (!active) continue;
      const ring = new THREE.Mesh(
        this.landingGeo,
        new THREE.MeshBasicMaterial({
          color: palette.light,
          transparent: true,
          opacity: 0.95,
          toneMapped: false,
          depthWrite: false,
        }),
      );
      ring.position.set(endPoint.x, endPoint.surface + 0.045, endPoint.z);
      ring.renderOrder = 7;
      this.previewGroup.add(ring);
      this.previewPulse = ring;
    }
  }

  private syncCheckpoints(state: FlightSceneState) {
    const special = state.view.special;
    const key = `${special ? special.checkpoints.join(",") : "classic"}:${state.finishOwner}:${state.playerCount}`;
    if (this.checkpointGroup.userData.key === key) return;
    clearGroup(this.checkpointGroup, true, this.markerKeep);
    this.checkpointPulses = [];
    this.finishPulse = undefined;
    if (this.finishHighlight) {
      this.board.remove(this.finishHighlight);
      this.finishHighlight.geometry.dispose();
      const material = this.finishHighlight.material;
      if (Array.isArray(material)) material.forEach((item) => item.dispose());
      else material.dispose();
      this.finishHighlight = undefined;
    }
    this.checkpointGroup.userData.key = key;
    const color = flightPlaneColorIndex(
      state.finishOwner * 4,
      state.playerCount,
    );
    const palette = palettes[color];
    const [dx, dz] = COLOR_DIRECTIONS[color];
    const fx = dx * 1.02;
    const fz = dz * 1.02;
    this.finishWorld = { x: fx, z: fz, color };
    const finishRing = new THREE.Mesh(
      new THREE.RingGeometry(0.52, 0.6, 36),
      new THREE.MeshBasicMaterial({
        color: palette.light,
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    finishRing.rotation.x = -Math.PI / 2;
    finishRing.position.set(fx, HUB_PAD_TOP + 0.01, fz);
    this.board.add(finishRing);
    this.finishHighlight = finishRing;

    // Golden goal beacon on the finish lane (replaces any text marker)
    const finishBeaconGroup = new THREE.Group();
    finishBeaconGroup.position.set(
      dx * FINISH_RADIUS,
      HUB_PAD_TOP,
      dz * FINISH_RADIUS,
    );
    const finishBaseRing = new THREE.Mesh(
      new THREE.RingGeometry(0.25, 0.33, 36),
      new THREE.MeshBasicMaterial({
        color: new THREE.Color("#ffc247"),
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    finishBaseRing.rotation.x = -Math.PI / 2;
    finishBaseRing.position.y = 0.035;
    finishBaseRing.renderOrder = 6;
    const finishDiamond = new THREE.Mesh(
      this.octaGeo,
      new THREE.MeshStandardMaterial({
        color: "#ffcf5c",
        emissive: "#a85f00",
        emissiveIntensity: 1.3,
        metalness: 0.5,
        roughness: 0.22,
        flatShading: true,
        transparent: true,
        opacity: 1,
      }),
    );
    finishDiamond.scale.setScalar(0.17);
    finishDiamond.position.y = 0.68;
    finishDiamond.rotation.y = 0.5;
    finishDiamond.renderOrder = 10;
    const finishGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: softDotTexture(),
        color: new THREE.Color("#ffc247"),
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      }),
    );
    finishGlow.position.y = 0.68;
    finishGlow.scale.set(1.0, 1.0, 1);
    finishGlow.renderOrder = 9;
    finishBeaconGroup.add(finishBaseRing, finishDiamond, finishGlow);
    this.checkpointGroup.add(finishBeaconGroup);
    this.finishPulse = {
      holder: finishBeaconGroup,
      diamond: finishDiamond,
      glow: finishGlow,
      y: 0.68,
      glowOpacity: 0.62,
    };
    if (!special) return;

    const gemGeo = new THREE.OctahedronGeometry(1, 0);
    const ringGeo = new THREE.TorusGeometry(0.25, 0.024, 8, 28);
    ringGeo.rotateX(Math.PI / 2);
    for (const position of special.checkpoints) {
      const [x, z] = flightGridColorPoint(color, position) ?? [0, 0];
      const group = new THREE.Group();
      group.position.set(x, TILE_TOP, z);
      const gem = new THREE.Mesh(
        gemGeo,
        new THREE.MeshStandardMaterial({
          color: "#ffd96a",
          metalness: 0.5,
          roughness: 0.22,
          emissive: "#a85f00",
          emissiveIntensity: 0.8,
          flatShading: true,
          transparent: true,
          opacity: 1,
        }),
      );
      gem.scale.setScalar(0.2);
      gem.renderOrder = 10;
      gem.position.y = 0.42;
      gem.castShadow = true;
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color: palette.light,
          transparent: true,
          opacity: 0.86,
          toneMapped: false,
        }),
      );
      ring.position.y = 0.03;
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: softDotTexture(),
          color: new THREE.Color("#ffc247"),
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          depthTest: false,
          toneMapped: false,
        }),
      );
      glow.position.y = 0.42;
      glow.scale.set(1.1, 1.1, 1);
      glow.renderOrder = 9;
      group.add(gem, ring, glow);
      this.checkpointGroup.add(group);
      this.checkpointPulses.push({
        group,
        gem,
        glow,
        ring,
        glowOpacity: 0.55,
        phase: position * 0.2,
      });
    }
  }

  // A shared destination has one pad, at its real board coordinate. The
  // selected plane supplies its effects and action, even in a stack.
  private landingAnchors(state: FlightSceneState) {
    const destinations = new Map<string, FlightMovePreview>();
    for (const preview of state.previews) {
      const point = planeWorldPoint(preview.plane, preview.to, state.playerCount);
      const key = `${point.x}:${point.z}`;
      if (!destinations.has(key) || preview.plane === state.activePlane)
        destinations.set(key, preview);
    }
    return Array.from(destinations.values(), preview => {
      const { x, z, surface } = planeWorldPoint(preview.plane, preview.to, state.playerCount);
      return { preview, x, y: surface, z };
    });
  }

  private syncMarkers(state: FlightSceneState) {
    clearGroup(this.markerGroup, true, this.markerKeep);
    this.padPulses = [];
    if (!this.width || !this.height) return;
    if (!state.interactive) return;
    const glowMap = softDotTexture();
    const gold = new THREE.Color("#ffc247");
    const anchors = this.landingAnchors(state);
    for (const anchor of anchors) {
      const { preview } = anchor;
      const color = flightPlaneColorIndex(preview.plane, state.playerCount);
      const palette = palettes[color];
      const active = state.activePlane === preview.plane;
      const total = preview.base + preview.weatherMove + preview.boost;
      const jumpExtra = preview.to - preview.from - total;
      const chained = preview.jumped && jumpExtra > 4;
      const holder = new THREE.Group();
      holder.position.set(anchor.x, anchor.y, anchor.z);
      const base = active ? 1.12 : 0.95;
      holder.scale.setScalar(base);
      const rings: THREE.Mesh[] = [];
      const addRing = (
        inner: number,
        outer: number,
        colorValue: THREE.ColorRepresentation,
        opacity: number,
      ) => {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry((inner + outer) / 2, (outer - inner) / 2, 10, 36),
          new THREE.MeshStandardMaterial({
            color: colorValue,
            transparent: true,
            opacity,
            toneMapped: false,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.055;
        ring.renderOrder = 6;
        ring.userData.baseScale = 1;
        holder.add(ring);
        rings.push(ring);
      };
      addRing(
        0.27,
        0.37,
        new THREE.Color(active ? "#ffbb19" : "#f9eed1"),
        1,
      );
      if (preview.returned) {
        addRing(
          0.38,
          0.46,
          new THREE.Color("#ff9a80"),
          active ? 0.95 : 0.72,
        );
      }
      if (preview.bounced) {
        addRing(
          0.38,
          0.45,
          new THREE.Color("#9fe0ff"),
          active ? 0.9 : 0.68,
        );
      }
      if (preview.jumped) {
        addRing(0.48, 0.58, gold, active ? 0.95 : 0.75);
        if (chained) addRing(0.65, 0.73, gold, active ? 0.88 : 0.65);
      } else if (preview.finish) {
        addRing(0.48, 0.58, gold, active ? 0.95 : 0.75);
      }
      const gemMat = new THREE.MeshStandardMaterial({
        color: preview.finish || active ? "#ffcf5c" : palette.dark,
        emissive: preview.finish || active ? "#d68a12" : palette.base,
        emissiveIntensity: active ? 1.25 : 0.85,
        metalness: 0.45,
        roughness: 0.22,
        flatShading: true,
      });
      gemMat.transparent = true;
      gemMat.opacity = 1;
      const gem = new THREE.Mesh(this.octaGeo, gemMat);
      gem.scale.setScalar(preview.finish || active ? 0.23 : 0.19);
      const gemY = 0.36;
      gem.position.y = gemY;
      gem.rotation.y = preview.plane * 0.8;
      gem.renderOrder = 10;
      holder.add(gem);
      const glowOpacity = active ? 0.88 : 0.55;
      const gemGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowMap,
          color: preview.finish ? gold : new THREE.Color(palette.light),
          transparent: true,
          opacity: glowOpacity,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          depthTest: false,
          toneMapped: false,
        }),
      );
      gemGlow.position.y = gemY;
      gemGlow.scale.set(active ? 1.05 : 0.82, active ? 1.05 : 0.82, 1);
      gemGlow.renderOrder = 9;
      holder.add(gemGlow);
      let beacon: THREE.Mesh | undefined;
      let beaconGlow: THREE.Sprite | undefined;
      let beaconGlowOpacity = 0;
      if (preview.jumped || preview.finish) {
        beacon = new THREE.Mesh(
          this.octaGeo,
          new THREE.MeshStandardMaterial({
            color: "#ffcf5c",
            emissive: "#a85f00",
            emissiveIntensity: active ? 1.25 : 0.9,
            metalness: 0.5,
            roughness: 0.22,
            flatShading: true,
            transparent: true,
            opacity: 1,
          }),
        );
        beacon.scale.setScalar(chained ? 0.22 : 0.16);
        beacon.position.y = 0.8;
        beacon.rotation.y = preview.plane;
        beacon.renderOrder = 10;
        holder.add(beacon);
        beaconGlowOpacity = active ? 0.72 : 0.5;
        beaconGlow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowMap,
            color: gold,
            transparent: true,
            opacity: beaconGlowOpacity,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            depthTest: false,
            toneMapped: false,
          }),
        );
        beaconGlow.position.y = 0.8;
        const glowSize = chained ? 1.15 : 0.9;
        beaconGlow.scale.set(glowSize, glowSize, 1);
        beaconGlow.renderOrder = 9;
        holder.add(beaconGlow);
      }
      const hints = this.buildLandingHints(
        preview,
        active,
        holder,
        glowMap,
        gemY,
      );
      this.markerGroup.add(holder);
      this.padPulses.push({
        holder,
        gem,
        gemGlow,
        gemY,
        glowOpacity,
        rings,
        hints,
        beacon,
        beaconGlow,
        beaconY: 0.8,
        beaconGlowOpacity,
        base,
        phase: preview.plane * 0.8,
        active,
        spin: active ? 1.9 : 1.25,
      });
    }
    // Golden jump arcs: one arc per hop, so a chained jump reads as two
    // connected leaps from the launch tile through the intermediate tile.
    for (const anchor of anchors) {
      const { preview } = anchor;
      if (!preview.jumped || preview.from <= 0) continue;
      const launch = preview.from + preview.base;
      if (launch >= 58 || preview.to <= launch) continue;
      const waypoints: number[] = [launch];
      if (
        preview.to - launch > 4 &&
        launch % 4 === 3 &&
        launch < 48 &&
        launch + 4 < preview.to
      ) {
        waypoints.push(launch + 4);
      }
      waypoints.push(preview.to);
      const active = state.activePlane === preview.plane;
      for (let index = 0; index < waypoints.length - 1; index++) {
        const from = planeWorldPoint(
          preview.plane,
          waypoints[index],
          state.playerCount,
        );
        const to = planeWorldPoint(
          preview.plane,
          waypoints[index + 1],
          state.playerCount,
        );
        const start = new THREE.Vector3(from.x, from.surface + 0.16, from.z);
        const end = new THREE.Vector3(to.x, to.surface + 0.16, to.z);
        const distance = start.distanceTo(end);
        const control = start.clone().add(end).multiplyScalar(0.5);
        control.y +=
          Math.min(1.8, 0.5 + distance * 0.2) + (index > 0 ? 0.12 : 0);
        const curve = new THREE.QuadraticBezierCurve3(start, control, end);
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(curve, 36, active ? 0.055 : 0.045, 8, false),
          new THREE.MeshBasicMaterial({
            color: new THREE.Color("#ffb733"),
            transparent: true,
            opacity: active ? 0.98 : 0.78,
            toneMapped: false,
            depthWrite: false,
            depthTest: false,
          }),
        );
        tube.renderOrder = 9;
        this.markerGroup.add(tube);
        const count = Math.max(
          5,
          Math.min(30, Math.round(curve.getLength() / 0.32)),
        );
        const beads = new THREE.InstancedMesh(
          this.beadGeo,
          new THREE.MeshBasicMaterial({
            color: new THREE.Color("#ffd45a"),
            toneMapped: false,
            transparent: true,
            opacity: 0.98,
            depthTest: false,
          }),
          count,
        );
        const matrix = new THREE.Matrix4();
        const point = new THREE.Vector3();
        const beadScale = new THREE.Vector3(1.45, 1.45, 1.45);
        const beadQuat = new THREE.Quaternion();
        for (let bead = 0; bead < count; bead++) {
          curve.getPointAt((bead + 0.5) / count, point);
          matrix.compose(
            point.clone().setY(point.y + 0.01),
            beadQuat,
            beadScale,
          );
          beads.setMatrixAt(bead, matrix);
        }
        beads.instanceMatrix.needsUpdate = true;
        beads.renderOrder = 10;
        this.markerGroup.add(beads);
      }
    }
  }

  private buildLandingHints(
    preview: FlightMovePreview,
    active: boolean,
    holder: THREE.Group,
    glowMap: THREE.Texture,
    gemY: number,
  ): LandingHintPulse[] {
    const plan = flightPreviewHintPlan(preview);
    const pulses: LandingHintPulse[] = [];
    if (plan.weather) {
      const slot = FLIGHT_HINT_SLOTS.weather;
      const group = new THREE.Group();
      group.position.set(slot.x, slot.y, slot.z);
      group.rotation.y = plan.weather.yaw;
      const material = new THREE.MeshBasicMaterial({
        color: FLIGHT_HINT_COLORS[plan.weather.weather],
        transparent: true,
        opacity: active ? 1 : 0.84,
        toneMapped: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      for (let index = 0; index < plan.weather.arrows; index++) {
        const arrow = new THREE.Mesh(this.hintArrowGeo, material);
        if (plan.weather.arrows > 1) {
          arrow.position.z = index === 0 ? 0.04 : -0.09;
          arrow.scale.setScalar(0.86);
        } else {
          arrow.scale.setScalar(0.95);
        }
        arrow.renderOrder = 8;
        group.add(arrow);
      }
      holder.add(group);
      pulses.push({
        group,
        kind: "weather",
        baseY: slot.y,
        initialRotation: group.rotation.y,
        phase: 0.3,
        spin: 0,
      });
    }
    if (plan.boost) {
      const slot = FLIGHT_HINT_SLOTS.boost;
      const group = new THREE.Group();
      group.position.set(slot.x, slot.y, slot.z);
      const material = new THREE.MeshBasicMaterial({
        color: FLIGHT_HINT_COLORS.boost,
        transparent: true,
        opacity: active ? 1 : 0.88,
        toneMapped: false,
        depthWrite: false,
      });
      const blades: [number, number][] = [
        [-0.055, 0.075],
        [0.055, -0.075],
      ];
      for (const [x, z] of blades) {
        const blade = new THREE.Mesh(this.hintBladeGeo, material);
        blade.position.set(x, 0, z);
        blade.rotation.y = 0.72;
        blade.renderOrder = 8;
        group.add(blade);
      }
      holder.add(group);
      pulses.push({
        group,
        kind: "boost",
        baseY: slot.y,
        initialRotation: 0,
        phase: 1.1,
        spin: 0,
      });
    }
    if (plan.shield) {
      const group = new THREE.Group();
      group.position.set(0, gemY, 0);
      const shell = new THREE.Mesh(
        this.shieldShellGeo,
        new THREE.MeshBasicMaterial({
          color: FLIGHT_HINT_COLORS.shieldShell,
          transparent: true,
          opacity: active ? 0.22 : 0.15,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false,
        }),
      );
      shell.renderOrder = 8;
      group.add(shell);
      const bandMaterial = new THREE.MeshBasicMaterial({
        color: FLIGHT_HINT_COLORS.shieldBand,
        transparent: true,
        opacity: active ? 0.95 : 0.78,
        toneMapped: false,
        depthWrite: false,
      });
      const horizontal = new THREE.Mesh(this.shieldBandGeo, bandMaterial);
      horizontal.rotation.x = Math.PI / 2;
      horizontal.renderOrder = 9;
      const vertical = new THREE.Mesh(this.shieldBandGeo, bandMaterial);
      vertical.rotation.z = Math.PI / 2;
      vertical.renderOrder = 9;
      group.add(horizontal, vertical);
      holder.add(group);
      pulses.push({
        group,
        kind: "shield",
        baseY: gemY,
        initialRotation: 0,
        phase: 0.7,
        spin: 0.9,
      });
    }
    if (plan.energyMotes > 0) {
      const slot = FLIGHT_HINT_SLOTS.energy;
      const group = new THREE.Group();
      group.position.set(slot.x, slot.y, slot.z);
      group.rotation.y = 0.4;
      const crystalMaterial = new THREE.MeshStandardMaterial({
        color: FLIGHT_HINT_COLORS.energy,
        emissive: "#1fa77a",
        emissiveIntensity: active ? 1.5 : 1.1,
        metalness: 0.35,
        roughness: 0.25,
        flatShading: true,
        transparent: true,
        opacity: 1,
      });
      const cluster: [number, number, number, number][] = [
        [0, 0.05, 0.02, 0.072],
        [-0.085, 0, 0.045, 0.05],
        [0.08, -0.01, -0.04, 0.056],
      ];
      for (const [x, y, z, scale] of cluster) {
        const mote = new THREE.Mesh(this.octaGeo, crystalMaterial);
        mote.position.set(x, y, z);
        mote.scale.setScalar(scale);
        mote.rotation.y = 0.5 + x * 4;
        mote.renderOrder = 10;
        group.add(mote);
      }
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowMap,
          color: new THREE.Color(FLIGHT_HINT_COLORS.energyGlow),
          transparent: true,
          opacity: active ? 0.55 : 0.4,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          depthTest: false,
          toneMapped: false,
        }),
      );
      glow.position.y = 0.03;
      glow.scale.set(0.5, 0.5, 1);
      glow.renderOrder = 9;
      group.add(glow);
      holder.add(group);
      pulses.push({
        group,
        kind: "energy",
        baseY: slot.y,
        initialRotation: 0.4,
        phase: 1.5,
        spin: 1.1,
      });
    }
    return pulses;
  }

  private startPlaneAnimations(
    animations: FlightPlaneAnimation[],
    state: FlightSceneState,
  ) {
    const now = performance.now();
    for (const animation of animations) {
      const entry = this.planes.get(animation.plane);
      if (!entry || animation.route.length < 2) continue;
      const points = animation.route.map((position) =>
        planeWorldPoint(animation.plane, position, state.playerCount),
      );
      const target = this.planeTargets.get(animation.plane);
      if (!target) continue;
      this.planeAnims.set(animation.plane, {
        entry,
        points,
        started: now,
        duration: Math.max(160, animation.duration),
        finalPosition: target.position.clone(),
        finalYaw: target.yaw,
        finalScale: target.scale,
        lastYaw: entry.rotation.y,
      });
    }
  }

  private frame = (now: number) => {
    if (this.destroyed) return;
    const state = this.state;
    const motion = !!state?.motion;
    this.applyPlanes(now, motion);
    this.applyPreviewPulse(now, motion);
    this.applyDie(now);
    this.diorama?.update(now, motion);
    for (const pad of this.padPulses) {
      const pulse = motion ? Math.sin(now * 0.0046 + pad.phase) : 0;
      pad.holder.scale.setScalar(
        pad.base *
          (pad.active ? 1.05 + 0.05 * pulse : 0.96 + 0.025 * pulse),
      );
      pad.gem.rotation.y =
        (motion ? now * 0.001 * pad.spin : 0) + pad.phase;
      const gemY = pad.gemY + (motion ? Math.sin(now * 0.0032 + pad.phase) * 0.035 : 0);
      pad.gem.position.y = gemY;
      pad.gemGlow.position.y = gemY;
      (pad.gemGlow.material as THREE.SpriteMaterial).opacity =
        pad.glowOpacity * (0.84 + 0.16 * pulse);
      if (pad.beacon && pad.beaconGlow) {
        const bob = motion ? Math.sin(now * 0.004 + pad.phase + 0.6) * 0.07 : 0;
        const y = pad.beaconY + bob;
        pad.beacon.rotation.y = motion ? now * 0.0018 + pad.phase : pad.phase;
        pad.beacon.position.y = y;
        pad.beaconGlow.position.y = y;
        (pad.beaconGlow.material as THREE.SpriteMaterial).opacity =
          pad.beaconGlowOpacity *
          (0.8 + 0.2 * Math.sin(now * 0.0046 + pad.phase));
      }
      for (const ring of pad.rings) {
        const ringBase = ring.userData.baseScale as number;
        ring.scale.setScalar(
          ringBase * (1 + (pad.active ? 0.06 : 0.03) * pulse),
        );
      }
      for (const hint of pad.hints) {
        hint.group.position.y =
          hint.baseY +
          (motion ? Math.sin(now * 0.0036 + pad.phase + hint.phase) * 0.026 : 0);
        if (hint.spin) {
          hint.group.rotation.y =
            hint.initialRotation + (motion ? now * 0.001 * hint.spin : 0);
        }
      }
    }
    if (motion) {
      for (const pulse of this.highlightPulses) {
        pulse.mesh.scale.setScalar(
          1.04 + 0.07 * Math.sin(now * 0.004 + pulse.phase),
        );
        if (pulse.glow) {
          (pulse.glow.material as THREE.SpriteMaterial).opacity =
            pulse.glowOpacity * (0.82 + 0.18 * Math.sin(now * 0.004 + pulse.phase));
          const scale = 1.5 + 0.14 * Math.sin(now * 0.004 + pulse.phase);
          pulse.glow.scale.set(scale, scale, 1);
        }
      }
      for (const checkpoint of this.checkpointPulses) {
        checkpoint.gem.rotation.y = now * 0.0019 + checkpoint.phase;
        checkpoint.group.position.y =
          TILE_TOP + 0.03 + Math.sin(now * 0.0032 + checkpoint.phase) * 0.05;
        (checkpoint.glow.material as THREE.SpriteMaterial).opacity =
          checkpoint.glowOpacity *
          (0.72 + 0.28 * Math.sin(now * 0.004 + checkpoint.phase));
        checkpoint.ring.scale.setScalar(
          1 + 0.1 * Math.sin(now * 0.0036 + checkpoint.phase),
        );
      }
      if (this.finishPulse) {
        const beacon = this.finishPulse;
        beacon.diamond.rotation.y = now * 0.0016 + 0.5;
        const y = beacon.y + Math.sin(now * 0.003 + 0.9) * 0.06;
        beacon.diamond.position.y = y;
        beacon.glow.position.y = y;
        (beacon.glow.material as THREE.SpriteMaterial).opacity =
          beacon.glowOpacity * (0.82 + 0.18 * Math.sin(now * 0.0038));
      }
      if (this.finishHighlight) {
        const material = this.finishHighlight.material as THREE.MeshBasicMaterial;
        material.opacity = 0.42 + 0.22 * Math.sin(now * 0.0038);
      }
    }
  };

  private applyPreviewPulse(now: number, motion: boolean) {
    if (!this.previewPulse) return;
    const scale = motion ? 1.04 + 0.07 * Math.sin(now * 0.0046) : 1;
    this.previewPulse.scale.setScalar(scale);
  }

  private applyPlanes(now: number, motion: boolean) {
    const state = this.state;
    for (const [plane, group] of this.planes) {
      const anim = this.planeAnims.get(plane);
      const rotor = group.userData.rotor as THREE.Group | undefined;
      if (rotor) {
        const t = motion && anim ? Math.min(1, (now - anim.started) / anim.duration) : 0;
        rotor.rotation.z = 0.68 + t * Math.PI * 8;
      }
      if (anim) {
        const t = Math.min(
          1,
          Math.max(0, (now - anim.started) / anim.duration),
        );
        const segments = anim.points.length - 1;
        const progress = Math.min(segments - 1e-6, t * segments);
        const segment = Math.floor(progress);
        const u = progress - segment;
        const from = anim.points[segment];
        const to = anim.points[segment + 1];
        const distance = Math.hypot(to.x - from.x, to.z - from.z);
        const lift = Math.min(1.15, 0.34 + distance * 0.13);
        const x = from.x + (to.x - from.x) * u;
        const z = from.z + (to.z - from.z) * u;
        const baseY = from.surface + (to.surface - from.surface) * u;
        group.position.set(x, baseY + Math.sin(Math.PI * u) * lift, z);
        const yaw = yawToward(to.x - from.x, to.z - from.z);
        let delta = yaw - anim.lastYaw;
        while (delta > Math.PI) delta -= Math.PI * 2;
        while (delta < -Math.PI) delta += Math.PI * 2;
        anim.lastYaw += delta * 0.3;
        group.rotation.y = anim.lastYaw;
        const scale =
          t > 0.82
            ? THREE.MathUtils.lerp(
                PLANE_SCALE,
                anim.finalScale,
                (t - 0.82) / 0.18,
              )
            : PLANE_SCALE;
        group.scale.setScalar(scale);
        if (t >= 1) {
          group.position.copy(anim.finalPosition);
          group.rotation.y = anim.finalYaw;
          group.scale.setScalar(anim.finalScale);
          this.planeAnims.delete(plane);
        }
        continue;
      }
      const target = this.planeTargets.get(plane);
      if (!target) continue;
      const selectable =
        !!state && state.interactive && state.selectablePlanes.has(plane);
      const active = selectable && state?.activePlane === plane;
      const hoverHeight =
        selectable && motion
          ? 0.045 + Math.sin(now * 0.0036 + plane) * 0.03 + (active ? 0.05 : 0)
          : 0;
      const desired = target.position
        .clone()
        .add(new THREE.Vector3(0, hoverHeight, 0));
      group.position.lerp(desired, 0.2);
      let delta = target.yaw - group.rotation.y;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      if (Math.abs(delta) > 0.002) group.rotation.y += delta * 0.2;
      else group.rotation.y = target.yaw;
      const scale = group.scale.x + (target.scale - group.scale.x) * 0.22;
      group.scale.setScalar(scale);
    }
  }

  private applyDie(now: number) {
    const die = this.die;
    if (!die) return;
    const restY = DIE_TRAY_TOP + DIE_SIZE / 2 + 0.004;
    if (!this.dieAnim) {
      if (!this.state?.motion) die.position.set(0, restY, 0);
      return;
    }
    const anim = this.dieAnim;
    const t = Math.min(1, Math.max(0, (now - anim.started) / anim.duration));
    const ease = 1 - Math.pow(1 - t, 3);
    const lift = Math.abs(Math.sin(t * Math.PI * 3)) * (1 - t) * 1.05;
    die.position.set(
      Math.sin(t * Math.PI * 2) * 0.1 * (1 - t),
      restY + lift,
      Math.cos(t * Math.PI * 1.5) * 0.08 * (1 - t),
    );
    const spin = new THREE.Quaternion().setFromAxisAngle(
      anim.spinAxis,
      (1 - ease) * Math.PI * 6,
    );
    die.quaternion.copy(spin.multiply(anim.targetQuat));
    if (t >= 1) {
      die.position.set(0, restY, 0);
      die.quaternion.copy(anim.targetQuat);
      this.dieAnim = undefined;
    }
  }

  private frameCamera() {
    if (!this.width || !this.height) return;
    this.camera.aspect = this.width / this.height;
    this.camera.fov = 34;
    this.camera.near = 0.1;
    this.camera.far = 140;
    const target = new THREE.Vector3(0, 0.02, 0.08);
    const narrow = this.camera.aspect < 0.95;
    const direction = (
      narrow
        ? new THREE.Vector3(0, 3, 0.78)
        : new THREE.Vector3(0, 2.5, 1.08)
    ).normalize();
    const points: THREE.Vector3[] = [];
    const half = 8.86;
    for (const x of [-half, half]) {
      for (const z of [-half, half]) {
        for (const y of [FELT_Y, 0.72]) {
          points.push(new THREE.Vector3(x, y, z));
        }
      }
    }
    const showDiorama =
      !!this.diorama && this.camera.aspect >= 1.32 && this.height >= 400;
    if (this.diorama) this.diorama.group.visible = showDiorama;
    // Frame the playable square. Scenic props beyond it can crop at the edges.
    fitFixedCamera(this.camera, target, direction, points, {
      left: 0.97,
      right: 0.97,
      top: 0.94,
      bottom: 0.95,
    });
    const cameraDistance = this.camera.position.distanceTo(target);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = cameraDistance + 10;
      this.scene.fog.far = cameraDistance + 40;
    }
  }

  private emitOverlay() {
    if (!this.state || !this.width || !this.height || this.destroyed) return;
    const state = this.state;
    this.scene.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);
    const project = (x: number, y: number, z: number) =>
      projectToScreen(
        new THREE.Vector3(x, y, z),
        this.camera,
        this.width,
        this.height,
      );
    const planes: FlightOverlayPlane[] = [];
    for (let plane = 0; plane < state.view.planePositionList.length; plane++) {
      const position = state.view.planePositionList[plane] ?? 0;
      const point = planeWorldPoint(plane, position, state.playerCount);
      const finished = position >= 57;
      const screen = project(
        point.x,
        point.surface + (finished ? 0.16 : 0.36),
        point.z,
      );
      const color = flightPlaneColorIndex(plane, state.playerCount);
      planes.push({
        plane,
        color,
        number: (plane % 4) + 1,
        position,
        x: screen.x,
        y: screen.y,
        selectable:
          state.interactive && state.selectablePlanes.has(plane),
        finished,
      });
    }
    const landings: FlightOverlayLanding[] = this.landingAnchors(state).map((anchor) => {
      const screen = project(anchor.x, anchor.y + LANDING_TOKEN_Y, anchor.z);
      return {
        plane: anchor.preview.plane,
        x: screen.x,
        y: screen.y,
        active: state.activePlane === anchor.preview.plane,
        preview: anchor.preview,
      };
    });
    const checkpoints: FlightOverlayCheckpoint[] = [];
    const special = state.view.special;
    if (special) {
      const color = flightPlaneColorIndex(
        state.finishOwner * 4,
        state.playerCount,
      );
      for (const position of special.checkpoints) {
        const [u, v] = flightGridColorPoint(color, position) ?? [0, 0];
        const screen = project(u, TILE_TOP + 0.86, v);
        checkpoints.push({ position, x: screen.x, y: screen.y });
      }
    }
    const finish = this.finishWorld
      ? (() => {
          const [dx, dz] = COLOR_DIRECTIONS[this.finishWorld!.color];
          const screen = project(
            dx * FINISH_RADIUS,
            FINISH_TOKEN_Y,
            dz * FINISH_RADIUS,
          );
          return { x: screen.x, y: screen.y };
        })()
      : null;
    this.options.onOverlay?.({ planes, landings, checkpoints, finish });
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.host3d?.destroy();
    this.host3d = undefined;
    clearGroup(this.markerGroup, true, this.markerKeep);
    // Include cached templates for teams no longer seated. disposeObject3D
    // deduplicates geometry/material references shared with live planes.
    for (const template of this.couriers.values()) this.scene.add(template);
    this.couriers.clear();
    disposeObject3D(this.scene, this.planeTemplateKeep);
    this.planes.clear();
    this.planeAnims.clear();
    this.planeTargets.clear();
  }
}
