import * as THREE from "three";
import { checkersCellPoint, checkersTargetCells } from "../../domain/checkers";
import type { CheckersView } from "../../domain/types";
import {
  convexHull,
  expandConvexPolygon,
  rotatePoint,
} from "../board25d/projection";
import type { Scene3dQuality } from "../scene3d/environment";
import { RendererHost } from "../scene3d/host";
import {
  SCENE_LIGHTING_PRESETS,
  applySceneEnvironment,
  createSceneLights,
} from "../scene3d/scenePresets";
import { createCheckersDiorama } from "../scene3d/checkersDiorama";
import type { DioramaHandle } from "../scene3d/toyProps";
import { createToyKit, softDotTexture } from "../scene3d/propKit";
import {
  applyRepeat,
  feltTextures,
  marbleTexture,
} from "../scene3d/textures";
import {
  alignTop,
  clearGroup,
  disposeObject3D,
  extrudeXZ,
  fitFixedCamera,
  projectToScreen,
  roundPolygonPoints,
  starPolygonPoints,
  woodCanvasTexture,
} from "../scene3d/toyTable";
import { summarizeCheckersRoute } from "./routeHints";

export interface CheckersSceneStatus {
  phase: "loading" | "ready" | "error";
  message?: string;
}

export interface CheckersOverlayPiece {
  key: string;
  player: number;
  pieceIndex: number;
  cell: number;
  x: number;
  y: number;
  own: boolean;
  movable: boolean;
  selected: boolean;
}

export interface CheckersOverlayLanding {
  cell: number;
  routeKey: string;
  hop: boolean;
  chain: boolean;
  steps: number;
  x: number;
  y: number;
  active: boolean;
}

export interface CheckersOverlayStep {
  cell: number;
  routeKey: string;
  step: number;
  x: number;
  y: number;
  active: boolean;
}

export interface CheckersOverlayCell {
  cell: number;
  x: number;
  y: number;
}

export interface CheckersOverlayRoute {
  routeKey: string;
  active: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CheckersOverlayLayout {
  cells: CheckersOverlayCell[];
  pieces: CheckersOverlayPiece[];
  landings: CheckersOverlayLanding[];
  steps: CheckersOverlayStep[];
  routes: CheckersOverlayRoute[];
}

export interface CheckersRouteOption {
  key: string;
  route: number[];
}

export interface CheckersMoveAnimation {
  player: number;
  pieceIndex: number;
  route: number[];
  duration: number;
}

export interface CheckersSceneState {
  view: CheckersView;
  actor: number;
  interactive: boolean;
  motion: boolean;
  selectedCell: number | null;
  hoveredCell: number | null;
  routes: CheckersRouteOption[];
  activeRouteKey: string | null;
  movableCells: Set<number>;
  lastRoute: number[] | null;
  animation: CheckersMoveAnimation | null;
}

export interface CheckersSceneOptions {
  quality?: Scene3dQuality;
  onStatus?: (status: CheckersSceneStatus) => void;
  onOverlay?: (layout: CheckersOverlayLayout) => void;
}

interface Palette {
  base: string;
  light: string;
  dark: string;
  side: string;
}

const palettes: Palette[] = [
  { base: "#e2483c", light: "#ffb296", dark: "#781a18", side: "#5c1614" },
  { base: "#3070e2", light: "#a4d2ff", dark: "#12307a", side: "#0f265c" },
  { base: "#de9c22", light: "#ffe898", dark: "#7a4a0a", side: "#603a08" },
  { base: "#249e5c", light: "#9af0b8", dark: "#0a4c2a", side: "#083a20" },
  { base: "#804cd8", light: "#d6bcff", dark: "#361a72", side: "#2a1458" },
  { base: "#e8722a", light: "#ffc88c", dark: "#80320c", side: "#64280a" },
];

const CELL_CENTER: [number, number] = [1200, 692.82];
const cellLocal: [number, number][] = Array.from({ length: 121 }, (_, cell) => {
  const [x, y] = checkersCellPoint(cell);
  return [(x - CELL_CENTER[0]) / 100, (y - CELL_CENTER[1]) / 100];
});

const OUTER_RADIUS = 7.72;
const INNER_RADIUS = 3.86;
const BOARD_BOTTOM = -0.62;
const BOARD_TOP = 0.085;
const CAMP_TOP = 0.14;
const SOCKET_TOP = 0.155;

const campPolygons = Array.from({ length: 6 }, (_, camp) =>
  expandConvexPolygon(
    convexHull(cellLocal.slice(camp * 10, camp * 10 + 10)),
    0.27,
  ),
);

const campOfCell = (cell: number) => Math.floor(cell / 10);

interface PieceEntry {
  key: string;
  player: number;
  pieceIndex: number;
  group: THREE.Group;
  cell: number;
  target: THREE.Vector3;
  targetScale: number;
}

interface MoveAnim {
  entry: PieceEntry;
  route: [number, number][];
  started: number;
  duration: number;
  finalCell: number;
}

interface HaloEntry {
  mesh: THREE.Mesh;
  phase: number;
}

interface LandingPulse {
  mesh: THREE.Object3D;
  phase: number;
  active: boolean;
}

interface HopBeacon {
  holder: THREE.Group;
  diamond: THREE.Mesh;
  glow: THREE.Sprite;
  diamondY: number;
  glowOpacity: number;
  rings: THREE.Mesh[];
  base: number;
  phase: number;
  active: boolean;
}

interface StepOrb {
  orb: THREE.Mesh;
  glow: THREE.Sprite;
  ring: THREE.Mesh;
  base: number;
  orbY: number;
  glowOpacity: number;
  ringOpacity: number;
  phase: number;
  order: number;
  active: boolean;
}

// Overlay projections for the visually hidden DOM hotspots (screen readers/scripts).
const LANDING_TOKEN_Y = 0.42;
const STEP_TOKEN_Y = 1.42;

const woodStarPoints = roundPolygonPoints(
  starPolygonPoints(OUTER_RADIUS, INNER_RADIUS),
  0.5,
  6,
);
const topStarPoints = roundPolygonPoints(
  starPolygonPoints(OUTER_RADIUS - 0.22, INNER_RADIUS - 0.11),
  0.42,
  6,
);
const brassStarPoints = roundPolygonPoints(
  starPolygonPoints(OUTER_RADIUS - 0.06, INNER_RADIUS - 0.03),
  0.47,
  6,
);

export class CheckersScene3D {
  private host3d?: RendererHost;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(34, 1, 0.1, 120);
  private board = new THREE.Group();
  private table = new THREE.Group();
  private diorama?: DioramaHandle;
  private previewGroup = new THREE.Group();
  private lastRouteGroup = new THREE.Group();
  private haloGroup = new THREE.Group();
  private markerGroup = new THREE.Group();
  private hopBeacons: HopBeacon[] = [];
  private stepOrbs: StepOrb[] = [];
  private width = 0;
  private height = 0;
  private quality: Scene3dQuality = "balanced";
  private status: CheckersSceneStatus = { phase: "loading" };
  private state?: CheckersSceneState;
  private rotationDeg = 0;
  private destroyed = false;

  private pieces = new Map<string, PieceEntry>();
  private playerMats: THREE.MeshPhysicalMaterial[] = [];
  private playerDarkMats: THREE.MeshStandardMaterial[] = [];
  private brassMat!: THREE.MeshStandardMaterial;
  private woodMat!: THREE.MeshPhysicalMaterial;
  private darkWoodMat!: THREE.MeshStandardMaterial;
  private campMats: THREE.MeshPhysicalMaterial[] = [];
  private ringInstances?: THREE.InstancedMesh;
  private dotInstances?: THREE.InstancedMesh;
  private movableHalos: HaloEntry[] = [];
  private selectedRing?: THREE.Mesh;
  private selectedGlow?: THREE.Mesh;
  private landingPulses: LandingPulse[] = [];
  private moveAnim?: MoveAnim;
  private lastOwnersKey = "";

  private baseGeo = new THREE.CylinderGeometry(0.28, 0.3, 0.1, 24);
  private collarGeo = new THREE.TorusGeometry(0.252, 0.038, 8, 26);
  private sphereGeo = new THREE.SphereGeometry(0.33, 32, 24);
  private haloGeo = new THREE.TorusGeometry(0.46, 0.034, 8, 36);
  private selectedGeo = new THREE.TorusGeometry(0.53, 0.04, 8, 40);
  private glowGeo = new THREE.CircleGeometry(0.5, 32);
  private beadGeo = new THREE.SphereGeometry(0.086, 12, 9);
  private octaGeo = new THREE.OctahedronGeometry(1, 0);
  private stepRingGeo = new THREE.RingGeometry(0.24, 0.33, 28);
  private markerKeep = new Set<unknown>([
    this.octaGeo,
    this.stepRingGeo,
    this.beadGeo,
    softDotTexture(),
  ]);
  private lastView?: CheckersView;

  private get markerZoom() {
    return this.width > 0 && this.width < 560 ? 1.35 : 1;
  }

  constructor(
    private container: HTMLElement,
    private options: CheckersSceneOptions = {},
  ) {
    this.quality = options.quality ?? "balanced";
    this.collarGeo.rotateX(Math.PI / 2);
    this.sphereGeo.scale(1, 0.86, 1);
    this.haloGeo.rotateX(Math.PI / 2);
    this.selectedGeo.rotateX(Math.PI / 2);
    this.glowGeo.rotateX(-Math.PI / 2);
    this.scene.background = new THREE.Color("#0b332e");
    this.scene.fog = new THREE.Fog("#0b332e", 27, 52);
    this.camera.position.set(0, 15, 13);
    this.board.rotation.order = "YXZ";
    this.scene.add(this.table, this.board, this.markerGroup);
    this.board.add(
      this.lastRouteGroup,
      this.haloGroup,
      this.previewGroup,
    );
    try {
      this.buildTable();
      this.buildDiorama();
      this.buildBoard();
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
          this.emitOverlay();
        },
        onError: (error) => this.fail(error),
      });
      this.host3d = host;
      host.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      host.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      void applySceneEnvironment(host.renderer, this.scene, "checkers");
      host.resize();
      host.start(this.frame);
    } catch (error) {
      this.fail(error);
    }
  }

  private report(phase: CheckersSceneStatus["phase"], message?: string) {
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

  private buildLights() {
    const preset = SCENE_LIGHTING_PRESETS.checkers;
    const shadowSize =
      preset.shadow.sizes[this.quality];
    const lights = createSceneLights("checkers", {
      shadowSize,
      castShadow: this.quality !== "performance",
    });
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
        base: "#18695c",
        accent: "#124f46",
        dark: "#0b3d37",
        light: "#2f8678",
      },
      { seed: 41, roughness: 0.93, normalScale: 2.2 },
    );
    applyRepeat(felt.map, 10);
    applyRepeat(felt.normalMap, 10);
    applyRepeat(felt.roughnessMap, 10);
    const table = new THREE.Mesh(
      new THREE.PlaneGeometry(90, 90),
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
    table.position.y = BOARD_BOTTOM;
    table.receiveShadow = true;
    this.table.add(table);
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
      gradient.addColorStop(0, "rgb(170 238 218 / 0.38)");
      gradient.addColorStop(0.42, "rgb(120 214 194 / 0.18)");
      gradient.addColorStop(0.75, "rgb(80 180 168 / 0.05)");
      gradient.addColorStop(1, "rgb(60 160 150 / 0)");
      poolContext.fillStyle = gradient;
      poolContext.fillRect(0, 0, 256, 256);
    }
    const poolMap = new THREE.CanvasTexture(poolCanvas);
    poolMap.colorSpace = THREE.SRGBColorSpace;
    const sheen = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      new THREE.MeshBasicMaterial({
        map: poolMap,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    sheen.rotation.x = -Math.PI / 2;
    sheen.position.y = BOARD_BOTTOM + 0.004;
    this.table.add(sheen);
    const boardShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(27, 27),
      new THREE.MeshBasicMaterial({
        color: "#03110f",
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    boardShadow.rotation.x = -Math.PI / 2;
    boardShadow.position.y = BOARD_BOTTOM + 0.006;
    boardShadow.scale.set(1, 1, 1);
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    if (context) {
      const gradient = context.createRadialGradient(128, 128, 12, 128, 128, 128);
      gradient.addColorStop(0, "rgb(0 0 0 / 0.9)");
      gradient.addColorStop(0.42, "rgb(0 0 0 / 0.66)");
      gradient.addColorStop(0.72, "rgb(0 0 0 / 0.26)");
      gradient.addColorStop(1, "rgb(0 0 0 / 0)");
      context.fillStyle = gradient;
      context.fillRect(0, 0, 256, 256);
    }
    const shadowTexture = new THREE.CanvasTexture(canvas);
    boardShadow.material.map = shadowTexture;
    boardShadow.material.needsUpdate = true;
    boardShadow.renderOrder = 0;
    this.table.add(boardShadow);
  }

  private buildDiorama() {
    const kit = createToyKit();
    this.diorama = createCheckersDiorama(kit);
    this.diorama.group.position.y = BOARD_BOTTOM;
    this.scene.add(this.diorama.group);
  }

  private buildBoard() {
    this.brassMat = new THREE.MeshStandardMaterial({
      color: "#e8bd6c",
      metalness: 0.92,
      roughness: 0.26,
      envMapIntensity: 0.95,
    });
    this.darkWoodMat = new THREE.MeshStandardMaterial({
      map: woodCanvasTexture(
        { base: "#7c4b2b", grain: "#4c2915", light: "#a36b40" },
        { repeat: 0.08, seed: 23 },
      ),
      color: "#ffffff",
      roughness: 0.5,
      metalness: 0.05,
      envMapIntensity: 0.6,
    });
    this.woodMat = new THREE.MeshPhysicalMaterial({
      map: woodCanvasTexture(
        { base: "#cf9557", grain: "#966232", light: "#e9ba7a" },
        { repeat: 0.08, seed: 11 },
      ),
      color: "#ffffff",
      roughness: 0.46,
      metalness: 0.02,
      clearcoat: 0.42,
      clearcoatRoughness: 0.24,
      envMapIntensity: 0.7,
    });

    const bodyGeo = alignTop(
      extrudeXZ(woodStarPoints, {
        depth: 0.42,
        bevel: 0.09,
        bevelSize: 0.09,
        bevelThickness: 0.09,
        curveSegments: 4,
      }),
      0,
    );
    const body = new THREE.Mesh(bodyGeo, this.darkWoodMat);
    body.castShadow = true;
    body.receiveShadow = true;
    this.board.add(body);

    const brassGeo = alignTop(
      extrudeXZ(brassStarPoints, {
        depth: 0.03,
        bevel: 0.018,
        bevelSize: 0.018,
        bevelThickness: 0.018,
        curveSegments: 4,
      }),
      0.058,
    );
    const brass = new THREE.Mesh(brassGeo, this.brassMat);
    brass.castShadow = true;
    brass.receiveShadow = true;
    this.board.add(brass);

    const topGeo = alignTop(
      extrudeXZ(topStarPoints, {
        depth: 0.03,
        bevel: 0.028,
        bevelSize: 0.028,
        bevelThickness: 0.028,
        curveSegments: 4,
      }),
      BOARD_TOP,
    );
    const top = new THREE.Mesh(topGeo, this.woodMat);
    top.receiveShadow = true;
    this.board.add(top);

    this.buildCamps();
    this.buildSockets();
    this.buildPieceMaterials();
  }

  private buildCamps() {
    for (let camp = 0; camp < 6; camp++) {
      const underlayPoints = roundPolygonPoints(
        expandConvexPolygon(
          convexHull(cellLocal.slice(camp * 10, camp * 10 + 10)),
          0.31,
        ),
        0.16,
        4,
      );
      const underlay = new THREE.Mesh(
        alignTop(
          extrudeXZ(underlayPoints, {
            depth: 0.016,
            bevel: 0.012,
            bevelSize: 0.012,
            bevelThickness: 0.012,
          }),
          CAMP_TOP - 0.006,
        ),
        this.brassMat,
      );
      underlay.receiveShadow = true;
      this.board.add(underlay);

      const platePoints = roundPolygonPoints(campPolygons[camp], 0.15, 4);
      const material = new THREE.MeshPhysicalMaterial({
        color: "#8d6c4b",
        roughness: 0.46,
        metalness: 0.07,
        clearcoat: 0.32,
        clearcoatRoughness: 0.28,
        envMapIntensity: 0.62,
      });
      this.campMats.push(material);
      const plate = new THREE.Mesh(
        alignTop(
          extrudeXZ(platePoints, {
            depth: 0.026,
            bevel: 0.018,
            bevelSize: 0.018,
            bevelThickness: 0.018,
          }),
          CAMP_TOP,
        ),
        material,
      );
      plate.receiveShadow = true;
      this.board.add(plate);
    }
  }

  private buildSockets() {
    const dishGeo = new THREE.CylinderGeometry(0.37, 0.385, 0.075, 24);
    const dishMat = new THREE.MeshStandardMaterial({
      color: "#2b170d",
      roughness: 0.54,
      metalness: 0.12,
      envMapIntensity: 0.5,
    });
    const dishes = new THREE.InstancedMesh(dishGeo, dishMat, 121);
    const matrix = new THREE.Matrix4();
    const ringGeo = new THREE.TorusGeometry(0.365, 0.032, 8, 30);
    ringGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      metalness: 0.78,
      roughness: 0.3,
      envMapIntensity: 0.95,
    });
    const rings = new THREE.InstancedMesh(ringGeo, ringMat, 121);
    const dotGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.025, 16);
    const dotMat = new THREE.MeshBasicMaterial({
      color: "#ffffff",
      toneMapped: false,
    });
    const dots = new THREE.InstancedMesh(dotGeo, dotMat, 121);
    const color = new THREE.Color();
    cellLocal.forEach(([x, z], cell) => {
      matrix.makeTranslation(x, SOCKET_TOP - 0.0375, z);
      dishes.setMatrixAt(cell, matrix);
      matrix.makeTranslation(x, SOCKET_TOP + 0.01, z);
      rings.setMatrixAt(cell, matrix);
      rings.setColorAt(cell, color.set("#d8ae62"));
      matrix.makeTranslation(x, SOCKET_TOP + 0.016, z);
      dots.setMatrixAt(cell, matrix);
      dots.setColorAt(cell, color.set("#ffffff"));
      const hide = new THREE.Matrix4().makeScale(0, 0, 0);
      dots.setMatrixAt(cell, hide.multiply(matrix));
    });
    dishes.receiveShadow = true;
    rings.receiveShadow = true;
    dishes.instanceMatrix.needsUpdate = true;
    rings.instanceMatrix.needsUpdate = true;
    dots.instanceMatrix.needsUpdate = true;
    if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
    if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
    this.ringInstances = rings;
    this.dotInstances = dots;
    this.board.add(dishes, rings, dots);
  }

  private buildPieceMaterials() {
    const tint = new THREE.Color();
    palettes.forEach((palette, index) => {
      const body = tint
        .set(palette.base)
        .lerp(new THREE.Color(palette.light), 0.45)
        .getStyle();
      this.playerMats.push(
        new THREE.MeshPhysicalMaterial({
          map: marbleTexture(
            { base: palette.base, light: body, vein: palette.light },
            { seed: 7 + index * 13, bands: 1.4 },
          ),
          color: "#ffffff",
          roughness: 0.2,
          metalness: 0.08,
          clearcoat: 0.8,
          clearcoatRoughness: 0.12,
          envMapIntensity: 0.95,
        }),
      );
      this.playerDarkMats.push(
        new THREE.MeshStandardMaterial({
          color: palette.dark,
          roughness: 0.36,
          metalness: 0.28,
          envMapIntensity: 0.7,
        }),
      );
    });
  }

  private createPiece(player: number, pieceIndex: number): PieceEntry {
    const group = new THREE.Group();
    const darkBase = new THREE.Mesh(
      this.baseGeo,
      this.playerDarkMats[player % palettes.length],
    );
    darkBase.position.y = 0.05;
    darkBase.castShadow = true;
    darkBase.receiveShadow = true;
    const collar = new THREE.Mesh(this.collarGeo, this.brassMat);
    collar.position.y = 0.125;
    collar.castShadow = true;
    const sphere = new THREE.Mesh(
      this.sphereGeo,
      this.playerMats[player % palettes.length],
    );
    sphere.position.y = 0.4;
    sphere.castShadow = true;
    sphere.receiveShadow = true;
    group.add(darkBase, collar, sphere);
    this.board.add(group);
    return {
      key: `${player}:${pieceIndex}`,
      player,
      pieceIndex,
      group,
      cell: 0,
      target: new THREE.Vector3(),
      targetScale: 1,
    };
  }

  private updateCamps(owners: Map<number, number>) {
    const key = [...owners.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([camp, player]) => `${camp}>${player}`)
      .join("|");
    if (key === this.lastOwnersKey) return;
    this.lastOwnersKey = key;
    const color = new THREE.Color();
    for (let camp = 0; camp < 6; camp++) {
      const owner = owners.get(camp);
      const material = this.campMats[camp];
      if (owner == null) {
        material.color.set("#93714c");
        material.roughness = 0.5;
        material.metalness = 0.05;
        material.clearcoat = 0.24;
      } else {
        const palette = palettes[owner % palettes.length];
        material.color
          .set(palette.base)
          .lerp(new THREE.Color(palette.dark), 0.2);
        material.roughness = 0.36;
        material.metalness = 0.08;
        material.clearcoat = 0.45;
        material.clearcoatRoughness = 0.26;
      }
      material.needsUpdate = true;
    }
    const rings = this.ringInstances;
    const dots = this.dotInstances;
    if (!rings || !dots) return;
    const hide = new THREE.Matrix4().makeScale(0, 0, 0);
    const matrix = new THREE.Matrix4();
    for (let cell = 0; cell < 121; cell++) {
      const camp = campOfCell(cell);
      const owner = owners.get(camp);
      const palette =
        owner != null ? palettes[owner % palettes.length] : undefined;
      const [x, z] = cellLocal[cell];
      rings.setColorAt(
        cell,
        color.set(palette ? palette.base : "#d2a552"),
      );
      if (palette) {
        matrix.makeTranslation(x, SOCKET_TOP + 0.016, z);
        dots.setMatrixAt(cell, matrix);
        dots.setColorAt(cell, color.set(palette.light));
      } else {
        dots.setMatrixAt(cell, hide);
        dots.setColorAt(cell, color.set("#ffffff"));
      }
    }
    if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
    if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
    dots.instanceMatrix.needsUpdate = true;
  }

  update(state: CheckersSceneState) {
    if (this.destroyed) return;
    const viewChanged = this.lastView !== state.view;
    this.lastView = state.view;
    this.state = state;
    const { view } = state;
    const perspective =
      state.actor >= 0 ? state.actor : Math.max(0, view.waitFor);
    const pos = view.pos[perspective] ?? view.pos[0] ?? 0;
    this.rotationDeg = (((60 * (3 - pos)) % 360) + 360) % 360;
    this.board.rotation.y = (-this.rotationDeg * Math.PI) / 180;

    const owners = new Map<number, number>();
    for (let player = 0; player < view.playerPieces.length; player++) {
      const targets = checkersTargetCells(view, player);
      const camp = targets[0] != null ? campOfCell(targets[0]) : -1;
      if (camp >= 0) owners.set(camp, player);
    }
    this.updateCamps(owners);

    if (viewChanged || state.animation) this.syncPieces(state);
    this.syncHalos(state);
    this.syncPreview(state);
    this.syncLastRoute(state);

    if (state.animation) {
      this.startMove(state.animation);
    } else if (this.moveAnim && viewChanged) {
      const entry = this.moveAnim.entry;
      const final = cellLocal[this.moveAnim.finalCell];
      if (
        Math.hypot(entry.target.x - final[0], entry.target.z - final[1]) > 0.35
      ) {
        this.moveAnim = undefined;
      }
    }
    this.scene.updateMatrixWorld(true);
    this.emitOverlay();
  }

  private syncPieces(state: CheckersSceneState) {
    const { view } = state;
    const occupants = new Map<number, string[]>();
    for (let player = 0; player < view.playerPieces.length; player++) {
      for (const cell of view.playerPieces[player]) {
        const list = occupants.get(cell) ?? [];
        list.push(`${player}:${view.playerPieces[player].indexOf(cell)}`);
        occupants.set(cell, list);
      }
    }
    const seen = new Set<string>();
    for (let player = 0; player < view.playerPieces.length; player++) {
      const cells = view.playerPieces[player];
      for (let pieceIndex = 0; pieceIndex < cells.length; pieceIndex++) {
        const cell = cells[pieceIndex];
        const key = `${player}:${pieceIndex}`;
        seen.add(key);
        let entry = this.pieces.get(key);
        if (!entry) {
          entry = this.createPiece(player, pieceIndex);
          this.pieces.set(key, entry);
          const [x, z] = cellLocal[cell];
          entry.group.position.set(x, SOCKET_TOP + 0.01, z);
        }
        const stack = occupants.get(cell) ?? [key];
        const stackIndex = Math.max(0, stack.indexOf(key));
        const stackCount = Math.max(1, stack.length);
        let dx = 0;
        let dz = 0;
        let scale = 1;
        if (stackCount > 1) {
          const angle = (stackIndex / stackCount) * Math.PI * 2 + cell * 1.7;
          dx = Math.cos(angle) * 0.23;
          dz = Math.sin(angle) * 0.23;
          scale = 0.8;
        }
        const [x, z] = cellLocal[cell];
        entry.cell = cell;
        entry.target.set(x + dx, SOCKET_TOP + 0.01, z + dz);
        entry.targetScale = scale;
      }
    }
    for (const [key, entry] of [...this.pieces]) {
      if (seen.has(key)) continue;
      this.board.remove(entry.group);
      this.pieces.delete(key);
    }
  }

  private syncHalos(state: CheckersSceneState) {
    for (const child of this.haloGroup.children) {
      const material = (child as THREE.Mesh).material;
      if (Array.isArray(material)) material.forEach((item) => item.dispose());
      else material?.dispose();
    }
    clearGroup(this.haloGroup, false);
    this.movableHalos = [];
    this.selectedRing = undefined;
    this.selectedGlow = undefined;
    if (!state.interactive || state.actor < 0) return;
    const palette = palettes[state.actor % palettes.length];
    let index = 0;
    for (const key of state.movableCells) {
      const entry = [...this.pieces.values()].find(
        (item) => item.player === state.actor && item.cell === key,
      );
      if (!entry) continue;
      const material = new THREE.MeshBasicMaterial({
        color: palette.light,
        transparent: true,
        opacity: 0.9,
        toneMapped: false,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.haloGeo, material);
      mesh.position.set(entry.target.x, SOCKET_TOP + 0.05, entry.target.z);
      mesh.scale.setScalar(this.markerZoom);
      mesh.renderOrder = 3;
      this.haloGroup.add(mesh);
      this.movableHalos.push({ mesh, phase: index * 0.9 });
      index += 1;
    }
    if (state.selectedCell != null) {
      const entry = [...this.pieces.values()].find(
        (item) =>
          item.player === state.actor && item.cell === state.selectedCell,
      );
      if (entry) {
        const ring = new THREE.Mesh(
          this.selectedGeo,
          new THREE.MeshBasicMaterial({
            color: "#ffe3a3",
            transparent: true,
            opacity: 0.95,
            toneMapped: false,
            depthWrite: false,
          }),
        );
        ring.position.set(entry.target.x, SOCKET_TOP + 0.075, entry.target.z);
        ring.scale.setScalar(this.markerZoom);
        ring.renderOrder = 4;
        this.haloGroup.add(ring);
        this.selectedRing = ring;
        const glow = new THREE.Mesh(
          this.glowGeo,
          new THREE.MeshBasicMaterial({
            color: "#ffd98a",
            transparent: true,
            opacity: 0.24,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          }),
        );
        glow.position.set(entry.target.x, SOCKET_TOP + 0.06, entry.target.z);
        glow.scale.setScalar(this.markerZoom);
        glow.renderOrder = 3;
        this.haloGroup.add(glow);
        this.selectedGlow = glow;
      }
    }
  }

  private routePoints(route: number[], liftScale = 1): THREE.Vector3[] {
    const points: THREE.Vector3[] = [];
    for (let index = 1; index < route.length; index++) {
      const from = cellLocal[route[index - 1]];
      const to = cellLocal[route[index]];
      const distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const lift = (0.42 + distance * 0.23) * liftScale;
      const steps = Math.max(8, Math.round(distance * 7));
      for (let step = index === 1 ? 0 : 1; step <= steps; step++) {
        const t = step / steps;
        points.push(
          new THREE.Vector3(
            from[0] + (to[0] - from[0]) * t,
            SOCKET_TOP + 0.14 + Math.sin(Math.PI * t) * lift,
            from[1] + (to[1] - from[1]) * t,
          ),
        );
      }
    }
    return points;
  }

  private syncPreview(state: CheckersSceneState) {
    clearGroup(
      this.previewGroup,
      true,
      new Set<unknown>([this.haloGeo, this.beadGeo]),
    );
    this.landingPulses = [];
    if (
      state.selectedCell == null ||
      !state.interactive ||
      state.actor < 0 ||
      !state.routes.length
    )
      return;
    const palette = palettes[state.actor % palettes.length];
    const zoom = this.markerZoom;
    for (const option of state.routes) {
      const summary = summarizeCheckersRoute(option.route);
      if (!summary) continue;
      const active = option.key === state.activeRouteKey;
      const points = this.routePoints(summary.route, active ? 1.08 : 0.86);
      if (points.length < 2) continue;
      const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
      const tube = new THREE.Mesh(
        new THREE.TubeGeometry(
          curve,
          Math.max(24, points.length * 2),
          0.03 * zoom,
          6,
          false,
        ),
        new THREE.MeshBasicMaterial({
          color: active ? palette.light : "#f0e4ce",
          transparent: true,
          opacity: active
            ? 0.64
            : summary.kind === "move"
              ? 0.2
              : 0.28,
          depthWrite: false,
          depthTest: !active,
          toneMapped: false,
        }),
      );
      tube.renderOrder = active ? 9 : 5;
      this.previewGroup.add(tube);
      if (active) {
        const length = curve.getLength();
        const count = Math.max(5, Math.min(90, Math.round(length / 0.46)));
        const beads = new THREE.InstancedMesh(
          this.beadGeo,
          new THREE.MeshBasicMaterial({
            color: new THREE.Color(1.55, 1.36, 0.92),
            toneMapped: false,
            transparent: true,
            opacity: 0.98,
            depthTest: false,
          }),
          count,
        );
        const matrix = new THREE.Matrix4();
        const beadRotation = new THREE.Quaternion();
        const beadScale = new THREE.Vector3(zoom, zoom, zoom);
        for (let index = 0; index < count; index++) {
          const point = curve.getPointAt((index + 0.5) / count);
          matrix.compose(
            new THREE.Vector3(point.x, point.y + 0.02, point.z),
            beadRotation,
            beadScale,
          );
          beads.setMatrixAt(index, matrix);
        }
        beads.instanceMatrix.needsUpdate = true;
        beads.renderOrder = 10;
        this.previewGroup.add(beads);
      }
      const end = summary.to;
      const [ex, ez] = cellLocal[end];
      const glow = new THREE.Mesh(
        new THREE.CircleGeometry(0.42, 28),
        new THREE.MeshBasicMaterial({
          color: palette.light,
          transparent: true,
          opacity: active ? 0.36 : 0.18,
          toneMapped: false,
          depthWrite: false,
        }),
      );
      glow.rotation.x = -Math.PI / 2;
      glow.position.set(ex, SOCKET_TOP + 0.05, ez);
      glow.scale.setScalar(zoom);
      glow.renderOrder = 6;
      this.previewGroup.add(glow);
      const ring = new THREE.Mesh(
        this.haloGeo,
        new THREE.MeshBasicMaterial({
          color: palette.light,
          transparent: true,
          opacity: active ? 0.95 : 0.56,
          toneMapped: false,
          depthWrite: false,
        }),
      );
      ring.position.set(ex, SOCKET_TOP + 0.07, ez);
      ring.scale.setScalar(1.03 * zoom);
      ring.renderOrder = 7;
      this.previewGroup.add(ring);
      const core = new THREE.Mesh(
        new THREE.CircleGeometry(0.11, 20),
        new THREE.MeshBasicMaterial({
          color: palette.light,
          transparent: true,
          opacity: active ? 1 : 0.62,
          toneMapped: false,
          depthWrite: false,
        }),
      );
      core.rotation.x = -Math.PI / 2;
      core.position.set(ex, SOCKET_TOP + 0.1, ez);
      core.scale.setScalar(zoom);
      core.renderOrder = 7;
      this.previewGroup.add(core);
      this.landingPulses.push({ mesh: ring, phase: end * 0.7, active });
    }
  }

  private syncLastRoute(state: CheckersSceneState) {
    const route = state.lastRoute;
    const key = `${route?.join("-") ?? ""}|${state.selectedCell != null ? "select" : ""}`;
    if (this.lastRouteGroup.userData.key === key) return;
    clearGroup(this.lastRouteGroup, true);
    this.lastRouteGroup.userData.key = key;
    if (!route || route.length < 2 || state.selectedCell != null) return;
    const points = this.routePoints(route, 0.72);
    if (points.length < 2) return;
    const curve = new THREE.CatmullRomCurve3(points, false, "centripetal");
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, Math.max(20, points.length), 0.018, 5, false),
      new THREE.MeshBasicMaterial({
        color: "#ffe6b6",
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    tube.renderOrder = 2;
    this.lastRouteGroup.add(tube);
    const end = route[route.length - 1];
    const [ex, ez] = cellLocal[end];
    const marker = new THREE.Mesh(
      new THREE.RingGeometry(0.12, 0.2, 24),
      new THREE.MeshBasicMaterial({
        color: "#ffe6b6",
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(ex, SOCKET_TOP + 0.06, ez);
    this.lastRouteGroup.add(marker);
  }

  private startMove(animation: CheckersMoveAnimation) {
    if (!animation.route || animation.route.length < 2) return;
    const key = `${animation.player}:${animation.pieceIndex}`;
    const entry = this.pieces.get(key);
    if (!entry) return;
    this.moveAnim = {
      entry,
      route: animation.route.map((cell) => cellLocal[cell] ?? [0, 0]),
      started: performance.now(),
      duration: Math.max(120, animation.duration),
      finalCell: animation.route[animation.route.length - 1],
    };
  }

  private frame = (now: number) => {
    if (this.destroyed) return;
    const state = this.state;
    const motion = !!state?.motion;
    if (this.moveAnim) {
      this.applyMoveAnim(now);
    }
    this.applyPieces(now, motion);
    this.diorama?.update(now, motion);
    if (motion) {
      for (const halo of this.movableHalos) {
        const scale =
          this.markerZoom * (1.04 + 0.06 * Math.sin(now * 0.004 + halo.phase));
        halo.mesh.scale.setScalar(scale);
      }
      if (this.selectedRing) {
        const scale =
          this.markerZoom * (1.04 + 0.045 * Math.sin(now * 0.0048));
        this.selectedRing.scale.setScalar(scale);
        this.selectedRing.rotation.y = now * 0.0004;
      }
      if (this.selectedGlow) {
        const material = this.selectedGlow.material as THREE.MeshBasicMaterial;
        material.opacity = 0.22 + 0.1 * Math.sin(now * 0.0048);
      }
      for (const hop of this.hopBeacons) {
        const wave = Math.sin(now * 0.0036 + hop.phase);
        hop.holder.scale.setScalar(
          hop.base * (1 + (hop.active ? 0.05 : 0.025) * wave),
        );
        hop.diamond.rotation.y =
          now * 0.0012 * (hop.active ? 1.9 : 1.2) + hop.phase;
        const y = hop.diamondY + Math.sin(now * 0.0024 + hop.phase) * 0.07;
        hop.diamond.position.y = y;
        hop.glow.position.y = y;
        (hop.glow.material as THREE.SpriteMaterial).opacity =
          hop.glowOpacity *
          (0.86 + 0.14 * Math.sin(now * 0.0042 + hop.phase + 0.9));
        for (const ring of hop.rings) {
          const base = ring.userData.baseScale as number;
          ring.scale.setScalar(
            base *
              (1 +
                (hop.active ? 0.08 : 0.04) *
                  Math.sin(now * 0.004 + hop.phase)),
          );
        }
      }
      for (const step of this.stepOrbs) {
        const wave =
          0.5 +
          0.5 *
            Math.sin(now * 0.0045 - step.order * 1.15 + step.phase);
        const scale =
          step.base * (0.82 + 0.3 * wave + (step.active ? 0.1 : 0));
        step.orb.scale.setScalar(scale);
        step.orb.position.y =
          step.orbY + Math.sin(now * 0.003 + step.phase) * 0.035;
        step.glow.position.y = step.orb.position.y;
        step.glow.scale.set(scale * 0.5, scale * 0.5, 1);
        (step.glow.material as THREE.SpriteMaterial).opacity =
          step.glowOpacity * (0.4 + 0.6 * wave);
        (step.orb.material as THREE.MeshBasicMaterial).opacity =
          0.65 + 0.35 * wave;
        step.ring.scale.setScalar(
          this.markerZoom * (1 + 0.12 * wave),
        );
        (step.ring.material as THREE.MeshBasicMaterial).opacity =
          step.ringOpacity * (0.45 + 0.55 * wave);
      }
      for (const pulse of this.landingPulses) {
        const scale =
          1.04 + 0.07 * Math.sin(now * 0.0042 + pulse.phase);
        pulse.mesh.scale.setScalar(
          (pulse.active ? scale : 1) * this.markerZoom,
        );
      }
    }
  };

  private applyMoveAnim(now: number) {
    const anim = this.moveAnim;
    if (!anim) return;
    const t = Math.min(1, Math.max(0, (now - anim.started) / anim.duration));
    const segments = anim.route.length - 1;
    const progress = Math.min(segments - 1e-6, t * segments);
    const segment = Math.floor(progress);
    const u = progress - segment;
    const from = anim.route[segment];
    const to = anim.route[segment + 1];
    const distance = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const arc = 0.46 + distance * 0.24 + (segments > 1 ? 0.15 : 0);
    const x = from[0] + (to[0] - from[0]) * u;
    const z = from[1] + (to[1] - from[1]) * u;
    const y = SOCKET_TOP + 0.01 + Math.sin(Math.PI * u) * arc;
    anim.entry.group.position.set(x, y, z);
    anim.entry.group.scale.setScalar(1.02 + Math.sin(Math.PI * u) * 0.05);
    if (t >= 1) {
      anim.entry.group.scale.setScalar(anim.entry.targetScale);
      this.moveAnim = undefined;
    }
  }

  private applyPieces(now: number, motion: boolean) {
    const state = this.state;
    for (const entry of this.pieces.values()) {
      if (this.moveAnim?.entry === entry) continue;
      const selected =
        !!state &&
        state.selectedCell === entry.cell &&
        entry.player === state.actor &&
        state.interactive;
      const hovered =
        !!state &&
        state.hoveredCell === entry.cell &&
        entry.player === state.actor &&
        state.interactive &&
        !selected;
      const desiredY = entry.target.y + (selected ? 0.14 : 0);
      const bob =
        selected && motion ? Math.sin(now * 0.0042) * 0.022 : 0;
      const desired = new THREE.Vector3(
        entry.target.x,
        desiredY + bob,
        entry.target.z,
      );
      entry.group.position.lerp(desired, 0.24);
      const desiredScale =
        entry.targetScale * (selected ? 1.06 : hovered ? 1.05 : 1);
      entry.group.scale.lerp(
        new THREE.Vector3(desiredScale, desiredScale, desiredScale),
        0.22,
      );
    }
  }

  private frameCamera() {
    if (!this.width || !this.height) return;
    this.camera.aspect = this.width / this.height;
    this.camera.fov = 34;
    this.camera.near = 0.1;
    this.camera.far = 120;
    const target = new THREE.Vector3(0, 0.05, 0.15);
    const direction = new THREE.Vector3(0, 1.16, 0.98).normalize();
    const points: THREE.Vector3[] = [];
    for (const [x, z] of starPolygonPoints(OUTER_RADIUS - 0.1, INNER_RADIUS)) {
      points.push(
        new THREE.Vector3(x, BOARD_BOTTOM, z),
        new THREE.Vector3(x, 0.7, z),
      );
    }
    const showDiorama =
      !!this.diorama && this.camera.aspect >= 1.22 && this.height >= 400;
    if (this.diorama) this.diorama.group.visible = showDiorama;
    if (showDiorama && this.diorama) {
      for (const point of this.diorama.fitPoints) {
        points.push(
          new THREE.Vector3(point.x, point.y + BOARD_BOTTOM, point.z),
        );
      }
    }
    fitFixedCamera(
      this.camera,
      target,
      direction,
      points,
      showDiorama
        ? { left: 0.97, right: 0.97, top: 0.94, bottom: 0.95 }
        : { left: 0.96, right: 0.96, top: 0.94, bottom: 0.95 },
    );
  }

  private emitOverlay() {
    if (!this.state || !this.width || !this.height || this.destroyed) return;
    const state = this.state;
    this.scene.updateMatrixWorld(true);
    this.camera.updateMatrixWorld(true);
    const projectCell = (cell: number, y: number) => {
      const [x, z] = cellLocal[cell];
      const [rx, rz] = rotatePoint(x, z, 0, 0, this.rotationDeg);
      return projectToScreen(
        new THREE.Vector3(rx, y, rz),
        this.camera,
        this.width,
        this.height,
      );
    };
    const projectPiece = (entry: PieceEntry) => {
      const point = entry.target.clone();
      point.y += 0.42;
      this.board.localToWorld(point);
      return projectToScreen(point, this.camera, this.width, this.height);
    };
    const cells: CheckersOverlayCell[] = cellLocal.map((_, cell) => {
      const screen = projectCell(cell, SOCKET_TOP);
      return { cell, x: screen.x, y: screen.y };
    });
    const pieces: CheckersOverlayPiece[] = [...this.pieces.values()].map(      (entry) => {
        const screen = projectPiece(entry);
        return {
          key: entry.key,
          player: entry.player,
          pieceIndex: entry.pieceIndex,
          cell: entry.cell,
          x: screen.x,
          y: screen.y,
          own: state.actor >= 0 && entry.player === state.actor,
          movable:
            state.interactive &&
            entry.player === state.actor &&
            state.movableCells.has(entry.cell),
          selected:
            entry.player === state.actor &&
            state.selectedCell === entry.cell,
        };
      },
    );
    const landings: CheckersOverlayLanding[] = [];
    const steps: CheckersOverlayStep[] = [];
    const routes: CheckersOverlayRoute[] = [];
    const projectPoint = (point: THREE.Vector3) => {
      const [rx, rz] = rotatePoint(
        point.x,
        point.z,
        0,
        0,
        this.rotationDeg,
      );
      return projectToScreen(
        new THREE.Vector3(rx, point.y, rz),
        this.camera,
        this.width,
        this.height,
      );
    };
    for (const option of state.routes) {
      const summary = summarizeCheckersRoute(option.route);
      if (!summary) continue;
      const active = option.key === state.activeRouteKey;
      const screen = projectCell(summary.to, SOCKET_TOP + LANDING_TOKEN_Y);
      landings.push({
        cell: summary.to,
        routeKey: option.key,
        hop: summary.kind !== "move",
        chain: summary.kind === "chain",
        steps: summary.steps,
        x: screen.x,
        y: screen.y,
        active,
      });
      for (let index = 1; index < summary.route.length - 1; index++) {
        const cell = summary.route[index];
        const step = projectCell(cell, SOCKET_TOP + STEP_TOKEN_Y);
        steps.push({
          cell,
          routeKey: option.key,
          step: index,
          x: step.x,
          y: step.y,
          active,
        });
      }
      if (active) {
        const points = this.routePoints(summary.route, 1.08).map(projectPoint);
        if (points.length) {
          const left = Math.min(...points.map((point) => point.x)) - 10;
          const top = Math.min(...points.map((point) => point.y)) - 10;
          const right = Math.max(...points.map((point) => point.x)) + 10;
          const bottom = Math.max(...points.map((point) => point.y)) + 10;
          routes.push({
            routeKey: option.key,
            active: true,
            x: left,
            y: top,
            width: Math.max(20, right - left),
            height: Math.max(20, bottom - top),
          });
        }
      }
    }
    this.syncPreviewEffects(landings, steps);
    this.options.onOverlay?.({ cells, pieces, landings, steps, routes });
  }

  private syncPreviewEffects(
    landings: CheckersOverlayLanding[],
    steps: CheckersOverlayStep[],
  ) {
    clearGroup(this.markerGroup, true, this.markerKeep);
    this.hopBeacons = [];
    this.stepOrbs = [];
    const glowMap = softDotTexture();
    const gold = new THREE.Color("#ffc247");
    const warm = new THREE.Color("#ffe3a0");
    for (const step of steps) {
      const [x, z] = cellLocal[step.cell];
      const [wx, wz] = rotatePoint(x, z, 0, 0, this.rotationDeg);
      const phase = step.cell * 0.7;
      const orbY = SOCKET_TOP + 0.62;
      const ring = new THREE.Mesh(
        this.stepRingGeo,
        new THREE.MeshBasicMaterial({
          color: step.active ? warm : new THREE.Color("#d6cdb4"),
          transparent: true,
          opacity: step.active ? 0.85 : 0.5,
          toneMapped: false,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(wx, SOCKET_TOP + 0.085, wz);
      ring.scale.setScalar(this.markerZoom);
      ring.renderOrder = 7;
      this.markerGroup.add(ring);
      const orb = new THREE.Mesh(
        this.beadGeo,
        new THREE.MeshBasicMaterial({
          color: new THREE.Color("#ffe49a"),
          transparent: true,
          opacity: step.active ? 0.98 : 0.72,
          toneMapped: false,
          depthWrite: false,
        }),
      );
      const base = (step.active ? 1.5 : 1.2) * this.markerZoom;
      orb.position.set(wx, orbY, wz);
      orb.scale.setScalar(base);
      orb.renderOrder = 8;
      this.markerGroup.add(orb);
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowMap,
          color: warm,
          transparent: true,
          opacity: step.active ? 0.75 : 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          depthTest: false,
          toneMapped: false,
        }),
      );
      glow.position.set(wx, orbY, wz);
      glow.scale.set(base * 0.5, base * 0.5, 1);
      glow.renderOrder = 9;
      this.markerGroup.add(glow);
      this.stepOrbs.push({
        orb,
        glow,
        ring,
        base,
        orbY,
        glowOpacity: step.active ? 0.75 : 0.42,
        ringOpacity: step.active ? 0.85 : 0.5,
        phase,
        order: step.step,
        active: step.active,
      });
    }
    for (const landing of landings) {
      // Plain moves keep the board-surface halo; single jumps get one golden
      // beacon, and chained jumps add an outer ring plus intermediate step orbs.
      if (!landing.hop) continue;
      const [x, z] = cellLocal[landing.cell];
      const [wx, wz] = rotatePoint(x, z, 0, 0, this.rotationDeg);
      const phase = landing.cell * 0.7;
      const active = landing.active;
      const chain = landing.chain;
      const holder = new THREE.Group();
      holder.position.set(wx, SOCKET_TOP + 0.02, wz);
      const base =
        (active ? (chain ? 1.14 : 1.06) : chain ? 0.96 : 0.86) *
        this.markerZoom;
      holder.scale.setScalar(base);
      const outer = new THREE.Mesh(
        new THREE.RingGeometry(0.5, 0.61, 44),
        new THREE.MeshBasicMaterial({
          color: gold,
          transparent: true,
          opacity: active ? 0.95 : 0.7,
          toneMapped: false,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      outer.rotation.x = -Math.PI / 2;
      outer.position.y = 0.075;
      outer.renderOrder = 7;
      outer.userData.baseScale = 1;
      holder.add(outer);
      const inner = new THREE.Mesh(
        new THREE.RingGeometry(0.3, 0.37, 36),
        new THREE.MeshBasicMaterial({
          color: active ? new THREE.Color("#fff0c2") : warm,
          transparent: true,
          opacity: active ? 0.95 : 0.65,
          toneMapped: false,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      inner.rotation.x = -Math.PI / 2;
      inner.position.y = 0.08;
      inner.renderOrder = 7;
      inner.userData.baseScale = 1;
      holder.add(inner);
      const rings = [outer, inner];
      if (chain) {
        const chainRing = new THREE.Mesh(
          new THREE.RingGeometry(0.74, 0.82, 52),
          new THREE.MeshBasicMaterial({
            color: gold,
            transparent: true,
            opacity: active ? 0.82 : 0.48,
            toneMapped: false,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        );
        chainRing.rotation.x = -Math.PI / 2;
        chainRing.position.y = 0.085;
        chainRing.renderOrder = 6;
        chainRing.userData.baseScale = 1;
        holder.add(chainRing);
        rings.push(chainRing);
      }
      const diamond = new THREE.Mesh(
        this.octaGeo,
        new THREE.MeshStandardMaterial({
          color: "#ffcf5c",
          emissive: "#a85f00",
          emissiveIntensity: active ? 1.25 : 0.85,
          metalness: 0.5,
          roughness: 0.22,
          flatShading: true,
          transparent: true,
          opacity: 1,
        }),
      );
      diamond.scale.setScalar(
        active ? (chain ? 0.34 : 0.3) : chain ? 0.27 : 0.23,
      );
      const diamondY = chain ? 1.24 : 1.12;
      diamond.position.y = diamondY;
      diamond.rotation.y = phase;
      diamond.renderOrder = 10;
      holder.add(diamond);
      const glowOpacity = active ? 0.72 : 0.5;
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowMap,
          color: gold,
          transparent: true,
          opacity: glowOpacity,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          depthTest: false,
          toneMapped: false,
        }),
      );
      const glowScale = active
        ? chain
          ? 1.72
          : 1.5
        : chain
          ? 1.3
          : 1.15;
      glow.position.y = diamondY;
      glow.scale.set(glowScale, glowScale, 1);
      glow.renderOrder = 9;
      holder.add(glow);
      this.markerGroup.add(holder);
      this.hopBeacons.push({
        holder,
        diamond,
        glow,
        diamondY,
        glowOpacity,
        rings,
        base,
        phase,
        active,
      });
    }
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.host3d?.destroy();
    this.host3d = undefined;
    clearGroup(this.markerGroup, true, this.markerKeep);
    disposeObject3D(this.scene);
    this.pieces.clear();
    clearGroup(this.haloGroup, false);
  }
}
