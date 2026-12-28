import * as THREE from "three";
import { RectAreaLightUniformsLib } from "three/addons/lights/RectAreaLightUniformsLib.js";
import {
  ballContacts,
  clothPocketMask,
  clubPockets,
  clubTrim,
  litCloth,
} from "./club-finish";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import {
  standardPoolLayout,
  poolLayout,
  jawPolygon,
  type PoolPoint,
  type PoolTableLayout,
} from "../../../domain/pool/table";
import {
  POOL_STRIKE_MS,
  type PoolBall,
  type PoolShot,
  type PoolView,
} from "../../../domain/pool/types";
import { POOL_PLAYBACK_RATE, interpolateBalls } from "../frames";
import { poolBallColors } from "../colors";
import type { PoolCursor } from "../aim";
import type { PoolPrediction } from "../prediction";
import { elevationAngle } from "../../../domain/pool/cue";
import {
  scenePalettes,
  type Scene3dQuality,
  type PoolEnvironment,
} from "../../scene3d/environment";
import {
  applyRepeat,
  carpetTexture,
  feltTextures,
  woodTexture,
} from "../../scene3d/textures";
import { applyHdri, placeSceneModel } from "../../scene3d/assets";
import { RendererHost } from "../../scene3d/host";

let areaLightsReady = false;
const ballRadius = standardPoolLayout.table.ballRadius;
const railHeight = 0.065;
const floorY = -0.74;
const cueLength = 0.82;

interface BallDrop {
  started: number;
  from: PoolPoint;
  pocket: PoolPoint;
}

interface LeadInCue {
  cue: PoolPoint;
  aim: number;
  power: number;
  elevation: number;
  startedAt: number;
  duration: number;
}
const up = new THREE.Vector3(0, 1, 0);
const ballFront = new THREE.Quaternion()
  .setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.38)
  .multiply(
    new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(1, 0, 0),
      -0.74,
    ),
  );

export type PoolScenePhase = "loading" | "ready" | "error";
export type PoolSceneInputMode = "aim" | "orbit";
export interface PoolSceneStatus {
  phase: PoolScenePhase;
  message?: string;
}
export interface PoolSceneAim {
  cue: PoolPoint | null;
  aim: number;
  power: number;
  elevation: number;
  prediction: PoolPrediction | null;
  visible: boolean;
}
export interface PoolSceneMetrics {
  phase: PoolScenePhase;
  message?: string;
  width: number;
  height: number;
  canvas: { width: number; height: number };
  devicePixelRatio: number;
  rendererPixelRatio: number;
  webgl: string;
  calls: number;
  triangles: number;
  objects: number;
  balls: number;
  lastResize: { at: number; width: number; height: number } | null;
  camera: {
    x: number;
    y: number;
    z: number;
    target: { x: number; y: number; z: number };
    fov: number;
    aspect: number;
  };
  fps: number;
}
export interface PoolSceneOptions {
  mode?: "orbit" | "play";
  onStatus?: (status: PoolSceneStatus) => void;
  onShotEnd?: () => void;
  onPocket?: (id: number) => void;
  onImpact?: (kind: "ball" | "rail", intensity: number) => void;
  onCueStrike?: (power: number) => void;
  rendererFactory?: () => THREE.WebGLRenderer;
  environment?: PoolEnvironment;
  quality?: Scene3dQuality;
  overlayHud?: boolean;
}

function ballTexture(
  id: number,
  eightBall: boolean,
  special?: "bolt" | "gold",
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const context = canvas.getContext("2d")!;
  const color =
    special === "bolt"
      ? "#2f80ed"
      : special === "gold"
        ? "#f2c94c"
        : (poolBallColors[id] ?? "#ddd");
  const striped = eightBall && id >= 9 && id <= 15;
  context.fillStyle = striped ? "#f5f2e8" : color;
  context.fillRect(0, 0, canvas.width, canvas.height);
  if (striped) {
    context.fillStyle = color;
    context.fillRect(0, 68, canvas.width, 120);
  }
  if (id !== 0) {
    const label = special === "bolt" ? "⚡" : special === "gold" ? "★" : String(id);
    for (const cx of [128, 384, 256]) {
      context.beginPath();
      context.arc(cx, 128, 38, 0, Math.PI * 2);
      context.fillStyle = "#faf8f1";
      context.fill();
      context.lineWidth = 3;
      context.strokeStyle = "rgb(23 35 48 / 20%)";
      context.stroke();
      context.fillStyle = "#172330";
      context.font = special || id >= 10 ? "700 40px sans-serif" : "700 48px sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(label, cx, 131);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

function tableGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext("2d")!;
  const gradient = context.createRadialGradient(128, 128, 10, 128, 128, 128);
  gradient.addColorStop(0, "rgb(255 246 222 / 0.22)");
  gradient.addColorStop(0.48, "rgb(255 236 196 / 0.1)");
  gradient.addColorStop(0.82, "rgb(255 228 180 / 0.02)");
  gradient.addColorStop(1, "rgb(255 228 180 / 0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const GUIDE_COLOR = 0xf4e8cf;
const GUIDE_DARK = 0x0a1f1b;

function line({
  color = GUIDE_COLOR,
  width = 0.01,
  opacity = 0.78,
  dashed = true,
}: {
  color?: number;
  width?: number;
  opacity?: number;
  dashed?: boolean;
} = {}): Line2 {
  const result = new Line2(
    new LineGeometry(),
    new LineMaterial({
      color,
      linewidth: width,
      worldUnits: true,
      transparent: true,
      opacity,
      depthWrite: false,
      dashed,
      dashSize: 0.075,
      gapSize: 0.045,
      dashScale: 1,
    }),
  );
  result.frustumCulled = false;
  result.renderOrder = 4;
  return result;
}

function setLinePoints(target: Line2, points: PoolPoint[]) {
  if (points.length < 2) {
    target.visible = false;
    return;
  }
  const values = new Float32Array(points.length * 3);
  points.forEach((point, index) => {
    values[index * 3] = point.x;
    values[index * 3 + 1] = 0.0042;
    values[index * 3 + 2] = point.y;
  });
  (target.geometry as LineGeometry).setPositions(values);
  target.computeLineDistances();
}

export class PoolScene3D {
  private host3d?: RendererHost;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(46, 1, 0.05, 20);
  private controls?: OrbitControls;
  private balls = new Map<number, THREE.Mesh>();
  private layout: PoolTableLayout = standardPoolLayout;
  private tableWidth = standardPoolLayout.table.width;
  private tableHeight = standardPoolLayout.table.height;
  private previous = new Map<number, PoolPoint>();
  private ballGeometry = new THREE.SphereGeometry(
    ballRadius,
    32,
    24,
  );
  private cue = new THREE.Group();
  private aimLine = line();
  private aimShadow = line({
    color: GUIDE_DARK,
    width: 0.016,
    opacity: 0.2,
    dashed: false,
  });
  private ghost = new THREE.Mesh(
    new THREE.SphereGeometry(ballRadius, 24, 18),
    new THREE.MeshBasicMaterial({
      color: GUIDE_COLOR,
      transparent: true,
      opacity: 0.15,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  private ghostRing = new THREE.Mesh(
    new THREE.RingGeometry(ballRadius * 0.99, ballRadius * 1.12, 48),
    new THREE.MeshBasicMaterial({
      color: GUIDE_COLOR,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  private raycaster = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private width = 0;
  private height = 0;
  private status: PoolSceneStatus = { phase: "loading" };
  private lastFrameAt = 0;
  private fps = 0;
  private lastResize: PoolSceneMetrics["lastResize"] = null;
  private latestView: PoolView | null = null;
  private playing: PoolShot | null = null;
  private playStarted = 0;
  private playShotNumber = -1;
  private playedPockets = new Set<number>();
  private playedImpacts = new Set<number>();
  private drops = new Map<number, BallDrop>();
  private aim: PoolSceneAim = {
    cue: null,
    aim: 0,
    power: 0,
    elevation: 0,
    prediction: null,
    visible: false,
  };
  private strikeAt = 0;
  private strikePower = 0;
  private leadInCue: LeadInCue | null = null;
  private resetting = false;
  private homePosition = new THREE.Vector3(0, 2.05, 1.85);
  private homeTarget = new THREE.Vector3(0, 0, 0);
  private userOrbited = false;
  private environment: PoolEnvironment = "midnight";
  private palette = scenePalettes.midnight;
  private quality: Scene3dQuality = "balanced";
  private overlayHud = false;
  private readonly club = typeof location === "undefined" ||
    new URLSearchParams(location.search).get("artPool") !== "classic";
  private contacts?: ReturnType<typeof ballContacts>;
  private wood = applyRepeat(woodTexture(), 3, 2);
  private carpet = applyRepeat(
    this.club ? carpetTexture("#203238", "#2b4246") : carpetTexture("#5a3d2c", "#7c5a42"),
    5, 4,
  );

  constructor(
    private container: HTMLElement,
    view: PoolView,
    private options: PoolSceneOptions = {},
  ) {
    this.latestView = view;
    this.quality = options.quality ?? "balanced";
    this.overlayHud = options.overlayHud ?? false;
    this.layout = poolLayout(view.mode);
    this.tableWidth = this.layout.table.width;
    this.tableHeight = this.layout.table.height;
    const tableScale = this.tableWidth / standardPoolLayout.table.width;
    this.homePosition.set(0, 2.05 * tableScale, 1.95 * tableScale);
    this.environment = options.environment ?? "midnight";
    this.palette = scenePalettes[this.environment];
    this.scene.background = new THREE.Color(this.palette.sky);
    this.scene.fog = new THREE.Fog(
      this.palette.fog,
      7 * tableScale,
      18 * tableScale,
    );
    this.camera.position.copy(this.homePosition);
    this.ghost.visible = false;
    this.ghost.renderOrder = 4;
    this.ghostRing.renderOrder = 5;
    this.aimLine.visible = false;
    this.aimShadow.visible = false;
    this.report("loading", "正在初始化 3D 桌面");
    try {
      const host = new RendererHost(this.container, {
        quality: this.quality,
        scene: this.scene,
        camera: this.camera,
        antialias: true,
        minPixelRatio: this.quality === "high" ? 2 : this.quality === "balanced" ? 1.25 : 1,
        // Keep antialiasing and fine texture detail without blooming the numbers.
        postOptions: { bloom: false, sharpen: true },
        autoDegrade: true,
        alpha: true,
        shadows: this.quality !== "performance",
        rendererFactory: options.rendererFactory,
        onContextLost: () => this.fail(new Error("WebGL 上下文丢失")),
        onSizePending: () => this.report("loading", "等待 3D 画布尺寸"),
        onResize: (width, height) => {
          this.width = width;
          this.height = height;
          this.lastResize = { at: performance.now(), width, height };
          this.aimLine.material.resolution.set(width, height);
          this.aimShadow.material.resolution.set(width, height);
          this.frameCamera(false);
          this.report("ready");
        },
        onError: (error) => this.fail(error),
      });
      this.host3d = host;
      host.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      host.renderer.toneMappingExposure = 1.04;
      host.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.controls = new OrbitControls(this.camera, host.canvas);
      this.controls.enableDamping = true;
      this.controls.enablePan = false;
      this.controls.addEventListener("start", () => {
        this.userOrbited = true;
      });
      this.controls.minDistance = 1.6 * (this.tableWidth / standardPoolLayout.table.width);
      this.controls.maxDistance = 4.2 * (this.tableWidth / standardPoolLayout.table.width);
      this.controls.minPolarAngle = 0.3;
      this.controls.maxPolarAngle = 1.34;
      this.controls.target.copy(this.homeTarget);
      this.controls.update();
      if (options.mode === "play") {
        this.controls.mouseButtons.LEFT = null;
        this.controls.mouseButtons.MIDDLE = THREE.MOUSE.ROTATE;
        this.controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
        this.controls.touches.ONE = null;
        this.controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
      }
      this.setupLights();
      this.setupTable();
      this.setupRoom();
      void applyHdri(host.renderer, this.scene, "studio", {
        intensity: this.club ? 0.067 : 0.06,
      });
      this.setupBalls(view.balls);
      if (this.club) {
        this.contacts = ballContacts(this.balls, ballRadius);
        this.scene.add(this.contacts.mesh);
      }
      this.setupCue();
      this.ghostRing.rotation.x = -Math.PI / 2;
      this.ghostRing.position.y = -ballRadius + 0.0035;
      this.ghost.add(this.ghostRing);
      this.scene.add(this.aimShadow, this.aimLine, this.ghost);
      this.frameCamera(true);
      host.resize();
      if (this.status.phase === "error") return;
      host.start(this.frame);
    } catch (error) {
      this.fail(error);
    }
  }

  private report(phase: PoolScenePhase, message?: string) {
    if (this.status.phase === phase && this.status.message === message) return;
    this.status = { phase, message };
    this.options.onStatus?.(this.status);
  }

  private fail(error: unknown) {
    this.destroy();
    this.report(
      "error",
      error instanceof Error ? error.message : "3D 桌面初始化失败",
    );
  }

  private clampCamera() {
    if (!this.camera) return;
    const scale = this.tableWidth / standardPoolLayout.table.width;
    const limitX = 4.4 * scale;
    const limitZ = 3.1 * scale;
    this.camera.position.x = Math.max(-limitX, Math.min(limitX, this.camera.position.x));
    this.camera.position.z = Math.max(-limitZ, Math.min(limitZ, this.camera.position.z));
    const limitY = Math.max(2.95 * scale, this.homePosition.y + 0.02);
    this.camera.position.y = Math.max(0.45, Math.min(limitY, this.camera.position.y));
  }

  private setupLights() {
    const scale = this.tableWidth / standardPoolLayout.table.width;
    const overhead = this.club && this.quality !== "performance";
    this.scene.add(new THREE.HemisphereLight("#eef4fa", this.club ? "#366260" : this.palette.ambient, this.club ? 0.46 : 0.45));
    if (overhead) {
      if (!areaLightsReady) {
        RectAreaLightUniformsLib.init();
        areaLightsReady = true;
      }
      // The diffuser scales with the table. The sun below supplies the
      // shadow component, since WebGL area lights have no shadow map.
      const fixture = new THREE.RectAreaLight("#fff5e7", 9, 1.7 * scale, 0.35 * scale);
      fixture.position.set(-0.07 * scale, 1.03 * scale, -0.12 * scale);
      fixture.lookAt(0, 0, 0);
      this.scene.add(fixture);
    }
    const key = new THREE.DirectionalLight(this.club ? "#fff5e5" : this.palette.sun, overhead ? 1.18 : this.club ? 1.65 : 3.3);
    key.position.set(-1.04, 3.8, -1.42);
    key.castShadow = this.quality !== "performance";
    const shadowSize = this.quality === "high" ? 2048 : this.quality === "balanced" ? 1024 : 512;
    key.shadow.mapSize.set(shadowSize, shadowSize);
    key.shadow.camera.left = -this.tableWidth * 0.74;
    key.shadow.camera.right = this.tableWidth * 0.74;
    key.shadow.camera.top = this.tableHeight * 1.35;
    key.shadow.camera.bottom = -this.tableHeight * 1.35;
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 8;
    key.shadow.bias = -0.00018;
    key.shadow.normalBias = 0.002;
    key.shadow.radius = this.club ? shadowSize / 265 : 3;
    this.scene.add(key);
    const rim = new THREE.PointLight(this.palette.fill, this.club ? 0.52 * scale ** 2 : 0.7, 4);
    rim.position.set(1.45, 0.85, 0.8).multiplyScalar(scale);
    this.scene.add(rim);
  }

  private setupTable() {
    const midnight = this.environment === "midnight";
    const wood = new THREE.MeshStandardMaterial({
      map: this.wood,
      color: "#f2dfca",
      roughness: 0.38,
      metalness: 0.06,
    });
    const bodyWood = new THREE.MeshStandardMaterial({
      map: this.wood,
      color: this.club ? "#704c43" : "#c39a76",
      roughness: 0.46,
    });
    const felt = feltTextures(
      midnight && this.club
        ? {
            base: "#086765",
            accent: "#0b615f",
            dark: "#075151",
            light: "#1a7970",
          }
        : midnight
        ? {
            base: "#1e7859",
            accent: "#1b6f53",
            dark: "#145a45",
            light: "#2a8766",
          }
        : {
            base: "#2a7394",
            accent: "#246a89",
            dark: "#1c5673",
            light: "#3a8aa9",
          },
      {
        seed: midnight ? 31 : 19,
        roughness: 0.93,
        normalScale: 1.2,
      },
    );
    applyRepeat(felt.map, 7, 3.5);
    applyRepeat(felt.normalMap, 7, 3.5);
    applyRepeat(felt.roughnessMap, 7, 3.5);
    const cloth = new THREE.MeshStandardMaterial({
      map: felt.map,
      vertexColors: this.club,
      normalMap: felt.normalMap,
      normalScale: new THREE.Vector2(0.19, 0.19),
      roughnessMap: felt.roughnessMap,
      roughness: 1,
      metalness: 0,
      envMapIntensity: 0.35,
      ...(this.club
        ? {
            alphaMap: clothPocketMask(this.layout),
            alphaTest: 0.02,
            transparent: true,
          }
        : {}),
    });
    const bed = new THREE.Mesh(
      this.club
        ? litCloth(this.tableWidth, this.tableHeight)
        : new THREE.BoxGeometry(this.tableWidth, 0.03, this.tableHeight),
      cloth,
    );
    bed.position.y = this.club ? 0 : -0.015;
    bed.receiveShadow = true;
    this.scene.add(bed);
    if (!this.club) {
      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(this.tableWidth * 0.97, this.tableHeight * 0.97),
        new THREE.MeshBasicMaterial({
          map: tableGlowTexture(),
          transparent: true,
          opacity: 0.62,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = 0.0012;
      glow.renderOrder = 1;
      this.scene.add(glow);
    }
    const marking = new THREE.MeshBasicMaterial({
      color: "#f6ecd4",
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      toneMapped: false,
    });
    for (const [x, radius, opacity] of [
      [-this.tableWidth / 4, 0.014, 0.32],
      [0, 0.011, 0.26],
      [this.tableWidth / 4, 0.017, 0.44],
    ] as const) {
      const spot = new THREE.Mesh(
        new THREE.CircleGeometry(radius, 20),
        marking.clone(),
      );
      (spot.material as THREE.MeshBasicMaterial).opacity = opacity;
      spot.rotation.x = -Math.PI / 2;
      spot.position.set(x, 0.0022, 0);
      spot.renderOrder = 2;
      this.scene.add(spot);
    }
    const headString = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(
          -this.tableWidth / 4,
          0.0026,
          -this.tableHeight / 2 + 0.05,
        ),
        new THREE.Vector3(
          -this.tableWidth / 4,
          0.0026,
          this.tableHeight / 2 - 0.05,
        ),
      ]),
      new THREE.LineBasicMaterial({
        color: "#f6ecd4",
        transparent: true,
        opacity: 0.17,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.scene.add(headString);
    const slateMaterial = new THREE.MeshStandardMaterial({
      color: "#24282c",
      roughness: 0.9,
    });
    let slate: THREE.Mesh;
    if (this.club) {
      const shape = new THREE.Shape();
      shape.moveTo(-this.tableWidth / 2 - 0.03, -this.tableHeight / 2 - 0.03);
      shape.lineTo(this.tableWidth / 2 + 0.03, -this.tableHeight / 2 - 0.03);
      shape.lineTo(this.tableWidth / 2 + 0.03, this.tableHeight / 2 + 0.03);
      shape.lineTo(-this.tableWidth / 2 - 0.03, this.tableHeight / 2 + 0.03);
      shape.closePath();
      for (const pocket of this.layout.pockets) {
        const hole = new THREE.Path();
        hole.absarc(
          pocket.x,
          -pocket.y,
          this.layout.table.pocketRadius * 1.12,
          0,
          Math.PI * 2,
          true,
        );
        shape.holes.push(hole);
      }
      slate = new THREE.Mesh(
        new THREE.ExtrudeGeometry(shape, {
          depth: 0.05,
          bevelEnabled: false,
          curveSegments: 20,
        }),
        slateMaterial,
      );
      slate.rotation.x = -Math.PI / 2;
      slate.position.y = -0.08;
    } else {
      slate = new THREE.Mesh(
        new THREE.BoxGeometry(
          this.tableWidth + 0.06,
          0.05,
          this.tableHeight + 0.06,
        ),
        slateMaterial,
      );
      slate.position.y = -0.055;
    }
    this.scene.add(slate);
    const apronHeight = 0.18;
    const apronTop = -0.07;
    const apron = new THREE.Mesh(
      new THREE.BoxGeometry(this.tableWidth + 0.2, apronHeight, this.tableHeight + 0.2),
      bodyWood,
    );
    apron.position.y = apronTop - apronHeight / 2;
    apron.castShadow = true;
    apron.receiveShadow = true;
    this.scene.add(apron);
    const apronInset = new THREE.Mesh(
      this.club
        ? new THREE.BoxGeometry(this.tableWidth + 0.203, 0.009, this.tableHeight + 0.203)
        : new THREE.BoxGeometry(this.tableWidth + 0.16, apronHeight * 0.22, this.tableHeight + 0.16),
      new THREE.MeshStandardMaterial({
        color: "#d0aa65",
        roughness: 0.36,
        metalness: 0.32,
      }),
    );
    apronInset.position.y = apronTop - apronHeight * 0.62;
    this.scene.add(apronInset);
    const legTop = apronTop - apronHeight + 0.02;
    const legHeight = legTop - floorY;
    const profile = [
      [0.082, 0], [0.082, 0.05], [0.058, 0.08], [0.088, 0.14], [0.088, 0.2],
      [0.052, 0.25], [0.052, 0.34], [0.096, 0.41], [0.096, 0.5], [0.072, 0.56],
    ].map(([radius, height]) => new THREE.Vector2(radius, (height / 0.56) * legHeight));
    const legGeometry = new THREE.LatheGeometry(profile, 20);
    const legPositions: [number, number][] = [
      [-this.tableWidth / 2 + 0.24, -this.tableHeight / 2 + 0.24],
      [this.tableWidth / 2 - 0.24, -this.tableHeight / 2 + 0.24],
      [-this.tableWidth / 2 + 0.24, this.tableHeight / 2 - 0.24],
      [this.tableWidth / 2 - 0.24, this.tableHeight / 2 - 0.24],
    ];
    for (const [x, z] of legPositions) {
      const leg = new THREE.Mesh(legGeometry, wood);
      leg.position.set(x, floorY, z);
      leg.castShadow = true;
      leg.receiveShadow = true;
      this.scene.add(leg);
      const capital = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, 0.06, 0.2),
        bodyWood,
      );
      capital.position.set(x, legTop + 0.02, z);
      capital.castShadow = true;
      this.scene.add(capital);
      const foot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.11, 0.035, 18),
        new THREE.MeshStandardMaterial({ color: "#221208", roughness: 0.6 }),
      );
      foot.position.set(x, floorY + 0.0175, z);
      this.scene.add(foot);
    }
    if (this.club) this.scene.add(clubTrim(this.layout, this.quality === "performance"));
    if (this.club) {
      this.scene.add(
        clubPockets(this.layout, this.quality === "performance"),
      );
    }
    const cushion = this.club ? new THREE.MeshStandardMaterial({
      color: midnight ? "#074f50" : "#17455b",
      roughness: .84,
    }) : new THREE.MeshStandardMaterial({
      map: this.wood,
      color: "#c79b73",
      roughness: 0.44,
      metalness: 0.06,
    });
    const railMesh = (points: PoolPoint[], height = railHeight) => {
      const shape = new THREE.Shape(
        points.map((point) => new THREE.Vector2(point.x, -point.y)),
      );
      const mesh = new THREE.Mesh(
        new THREE.ExtrudeGeometry(shape, {
          depth: height - (this.club ? 0.003 : 0),
          bevelEnabled: this.club,
          bevelSize: 0.003,
          bevelThickness: 0.003,
          bevelOffset: -0.003,
          bevelSegments: 4,
        }),
        cushion,
      );
      mesh.rotation.x = -Math.PI / 2;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    };
    for (const rail of this.layout.rails) railMesh(rail.points);
    for (const jaw of this.layout.jaws)
      railMesh(jawPolygon(jaw), railHeight * 0.94);
    const sightMaterial = new THREE.MeshStandardMaterial({
      color: "#f8eac8",
      roughness: 0.4,
      metalness: 0.22,
    });
    const sight = (x: number, z: number, alongX: boolean) => {
      const marker = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.016, 0.007, 4),
        sightMaterial,
      );
      if (this.club) {
        if (alongX) z += Math.sign(z) * .045;
        else x += Math.sign(x) * .045;
      }
      marker.position.set(x, railHeight + 0.003, z);
      marker.rotation.y = alongX ? Math.PI / 4 : 0;
      this.scene.add(marker);
    };
    for (let index = 1; index <= 7; index++) {
      if (index === 4) continue;
      const x = (-this.tableWidth / 2) + (this.tableWidth * index) / 8;
      sight(x, -this.tableHeight / 2 - 0.0225, true);
      sight(x, this.tableHeight / 2 + 0.0225, true);
    }
    for (let index = 1; index <= 3; index++) {
      if (index === 2) continue;
      const z = (-this.tableHeight / 2) + (this.tableHeight * index) / 4;
      sight(-this.tableWidth / 2 - 0.0225, z, false);
      sight(this.tableWidth / 2 + 0.0225, z, false);
    }
    const pocketMaterial = new THREE.MeshStandardMaterial({
      color: "#030305",
      metalness: 0.85,
      roughness: 0.95,
    });
    const pocketRimMaterial = new THREE.MeshStandardMaterial({
      color: this.club ? "#352117" : "#7a5634",
      roughness: 0.46,
      metalness: 0.34,
    });
    const pocketRadius = this.layout.table.pocketRadius;
    if (!this.club) {
      for (const pocket of this.layout.pockets) {
        const hole = new THREE.Mesh(
          new THREE.CylinderGeometry(
            pocketRadius * 0.94,
            pocketRadius * 0.94,
            0.03,
            28,
          ),
          pocketMaterial,
        );
        hole.position.set(pocket.x, 0.003, pocket.y);
        this.scene.add(hole);
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(pocketRadius * 0.99, 0.009, 10, 48),
          pocketRimMaterial,
        );
        rim.rotation.x = Math.PI / 2;
        rim.position.set(pocket.x, 0.005, pocket.y);
        rim.receiveShadow = true;
        this.scene.add(rim);
      }
    }
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(13, 11),
      new THREE.MeshStandardMaterial({
        map: this.carpet,
        color: this.club ? "#879ea3" : this.environment === "midnight" ? "#d6baa0" : "#bcc8d4",
        roughness: 0.96,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = floorY;
    floor.receiveShadow = true;
    this.scene.add(floor);
  }

  private setupRoom() {
    const tableScale = this.tableWidth / standardPoolLayout.table.width;
    const midnight = this.environment === "midnight";
    const trimColor = midnight ? "#b1814a" : "#c3a05a";
    const roomWood = applyRepeat(
      woodTexture(
        midnight ? "#8a5a37" : "#4c5f76",
        midnight ? "#5a351e" : "#2d3d50",
      ),
      2,
      2,
    );
    const panel = new THREE.MeshStandardMaterial({
      map: roomWood,
      color: midnight ? "#c4a58a" : "#bccddd",
      roughness: 0.84,
    });
    const trim = new THREE.MeshStandardMaterial({
      color: trimColor,
      roughness: 0.6,
      metalness: 0.18,
    });
    const width = 5.2 * tableScale;
    const depth = (this.club ? 4.9 : 3.5) * tableScale;
    const ceiling = floorY + 3.25;
    for (const [x, z, sx, sz] of [
      [-width, 0, 0.18, depth * 2],
      [width, 0, 0.18, depth * 2],
      [0, -depth, width * 2, 0.18],
      [0, depth, width * 2, 0.18],
    ]) {
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(sx, ceiling - floorY, sz),
        panel,
      );
      wall.position.set(x, (ceiling + floorY) / 2, z);
      wall.receiveShadow = true;
      this.scene.add(wall);
      const baseboard = new THREE.Mesh(
        new THREE.BoxGeometry(sx * 1.01, 0.12, sz * 1.01),
        trim,
      );
      baseboard.position.set(x, floorY + 0.06, z);
      this.scene.add(baseboard);
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(sx * 1.02, 0.08, sz * 1.02),
        trim,
      );
      beam.position.set(x, ceiling - 0.06, z);
      this.scene.add(beam);
    }
    const ceilingMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width * 2.4, depth * 2.4),
      new THREE.MeshStandardMaterial({
        color: this.environment === "midnight" ? "#2b1c12" : "#1a2029",
        roughness: 1,
      }),
    );
    ceilingMesh.rotation.x = Math.PI / 2;
    ceilingMesh.position.y = ceiling;
    this.scene.add(ceilingMesh);
    // Use inexpensive point lights only on tables without the diffuser.
    const bulbs = !this.club || this.quality === "performance" ? [-0.72, 0, 0.72] : [];
    for (const x of bulbs) {
      const bulb = new THREE.PointLight(
        "#ffd59b",
        this.club ? 0.87 * tableScale ** 2 : midnight ? 0.9 : 0.95,
        5.6 * tableScale,
        1.7,
      );
      bulb.position.set(x * tableScale, this.club ? 1.2 * tableScale : ceiling - 0.48, -0.18 * tableScale);
      this.scene.add(bulb);
    }
    for (const side of [-1, 1]) {
      const sconce = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.07, 0.05),
        new THREE.MeshBasicMaterial({ color: "#ffdca8" }),
      );
      sconce.position.set(side * width * 0.42, ceiling - 0.55, -depth + 0.12);
      this.scene.add(sconce);
      const glow = new THREE.PointLight("#ffbe78", 0.55, 3.4, 1.8);
      glow.position.set(side * width * 0.42, ceiling - 0.62, -depth + 0.4);
      this.scene.add(glow);
    }
    const backdrop = new THREE.Mesh(
      new THREE.BoxGeometry(7.4, 2.35, 0.12),
      new THREE.MeshStandardMaterial({
        map: roomWood,
        color: midnight ? "#b5977e" : "#aabccf",
        roughness: 0.84,
      }),
    );
    backdrop.position.set(0, floorY + 1.2, -depth + 0.1);
    backdrop.receiveShadow = true;
    this.scene.add(backdrop);
    const neon = new THREE.Mesh(
      new THREE.BoxGeometry(3.6, 0.06, 0.05),
      new THREE.MeshBasicMaterial({ color: midnight ? "#ffb45e" : "#8fe4ff" }),
    );
    neon.position.set(0, floorY + 2.2, -depth + 0.18);
    this.scene.add(neon);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 1.05),
      new THREE.MeshBasicMaterial({ color: midnight ? "#5d3d22" : "#1b2f3a" }),
    );
    screen.position.set(0, floorY + 1.55, -depth + 0.17);
    this.scene.add(screen);
    const galleryFrame = new THREE.MeshStandardMaterial({
      color: midnight ? "#cb9859" : "#8296ab", metalness: 0.42, roughness: 0.42,
    });
    const galleryGlass = new THREE.MeshStandardMaterial({
      color: midnight ? "#405a6c" : "#21445c",
      emissive: midnight ? "#182735" : "#15344b", emissiveIntensity: 0.55, metalness: 0.15, roughness: 0.35,
    });
    for (const x of [-3.3, -2.22, 2.22, 3.3]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.86 * tableScale, 1.55, 0.052), galleryFrame);
      frame.position.set(x * tableScale, floorY + 1.7, -depth + 0.14);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.79 * tableScale, 1.48), galleryGlass);
      glass.position.copy(frame.position).z += 0.028;
      this.scene.add(frame, glass);
    }
    const shelfLight = new THREE.PointLight(
      midnight ? "#ffb86b" : "#b7e8ff",
      0.9,
      4,
    );
    shelfLight.position.set(0, floorY + 1.6, -depth + 0.8);
    this.scene.add(shelfLight);
    const artMaterial = new THREE.MeshStandardMaterial({
      color: midnight ? "#8c5c32" : "#3c4657",
      roughness: 0.7,
    });
    for (const x of [-1.5, 1.5]) {
      const art = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.66, 0.05), artMaterial);
      art.position.set(x * tableScale, floorY + 1.75, -depth + 0.16);
      this.scene.add(art);
    }
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 0.95, 0.5),
      new THREE.MeshStandardMaterial({
        map: roomWood,
        color: midnight ? "#b99a80" : "#9fb1c4",
        roughness: 0.55,
        metalness: 0.15,
      }),
    );
    bar.position.set(0, floorY + 0.475, -depth + 0.4);
    bar.castShadow = true;
    this.scene.add(bar);
    const barTop = new THREE.Mesh(
      new THREE.BoxGeometry(6.6, 0.07, 0.6),
      new THREE.MeshStandardMaterial({
        color: midnight ? "#d2a25d" : "#8c98a8",
        roughness: 0.3,
        metalness: 0.35,
      }),
    );
    barTop.position.set(0, floorY + 0.985, -depth + 0.4);
    this.scene.add(barTop);
    for (const x of [-2.3, -0.8, 0.8, 2.3]) {
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.065, 0.075, 0.34, 12),
        new THREE.MeshStandardMaterial({
          color: x < 0 ? "#7c9c6a" : "#b67447",
          roughness: 0.32,
          metalness: 0.12,
        }),
      );
      bottle.position.set(x, floorY + 1.19, -depth + 0.42);
      this.scene.add(bottle);
    }
    void placeSceneModel(
      this.scene,
      "lamp",
      [(width - 1.0) * tableScale, floorY, -depth + 1.25],
      1.55,
      0.2,
    );
    void placeSceneModel(
      this.scene,
      "cactus",
      [(-width + 1.1) * tableScale, floorY, -depth + 1.35],
      0.85,
      0.4,
    );
    for (const x of [-1.65, 1.65]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.72, 0.05), trim);
      frame.position.set(x, floorY + 1.9, -depth + 0.14);
      this.scene.add(frame);
      const poster = new THREE.Mesh(
        new THREE.PlaneGeometry(0.88, 0.56),
        new THREE.MeshBasicMaterial({ color: midnight ? "#8b6234" : "#3c5968" }),
      );
      poster.position.set(x, floorY + 1.9, -depth + 0.17);
      this.scene.add(poster);
    }
    for (const x of [-width + 0.12, width - 0.12]) {
      for (const z of [-1.8, 1.4]) {
        const sconce = new THREE.Mesh(
          new THREE.SphereGeometry(0.08, 12, 10),
          new THREE.MeshStandardMaterial({
            color: "#ffe0a8",
            emissive: "#ffb968",
            emissiveIntensity: 0.9,
            roughness: 0.4,
          }),
        );
        sconce.position.set(x, floorY + 2.05, z);
        this.scene.add(sconce);
      }
    }
    for (const x of [-2.3, -0.8, 0.8, 2.3]) {
      const lamp = new THREE.Mesh(
        new THREE.ConeGeometry(0.26, 0.2, 18),
        new THREE.MeshStandardMaterial({
          color: "#e3c489",
          roughness: 0.5,
          emissive: "#6b4a20",
          emissiveIntensity: 0.4,
        }),
      );
      lamp.position.set(x, ceiling - 0.28, -1.2);
      this.scene.add(lamp);
      const glow = new THREE.PointLight(
        "#ffd49a",
        midnight ? 0.4 : 0.55,
        2.6,
      );
      glow.position.set(x, ceiling - 0.5, -1.2);
      this.scene.add(glow);
    }
    for (let index = 0; index < 4; index++) {
      const cue = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011, 0.018, 1.5, 8),
        new THREE.MeshStandardMaterial({
          color: "#d4ad74",
          roughness: 0.35,
          metalness: 0.1,
        }),
      );
      cue.position.set(-width + 0.3, floorY + 0.78, -1.3 + index * 0.16);
      cue.rotation.z = 0.12;
      cue.rotation.x = 0.1;
      this.scene.add(cue);
    }
    for (const [x, z] of [
      [-2.7, 1.25],
      [2.7, 1.25],
      [-3.5, -0.8],
      [3.5, -0.8],
    ]) {
      const stool = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.2, 0.5, 16),
        new THREE.MeshStandardMaterial({
          color: midnight ? "#563a28" : "#2d3741",
          roughness: 0.6,
        }),
      );
      stool.position.set(x * tableScale, floorY + 0.25, z);
      stool.castShadow = true;
      this.scene.add(stool);
      const cushion = new THREE.Mesh(
        new THREE.CylinderGeometry(0.26, 0.26, 0.07, 16),
        new THREE.MeshStandardMaterial({
          color: midnight ? "#9b5f37" : "#445c70",
          roughness: 0.8,
        }),
      );
      cushion.position.set(x * tableScale, floorY + 0.535, z);
      this.scene.add(cushion);
    }
    if (this.environment === "arena") {
      for (const z of [-2.4, 2.4])
        for (const x of [-2.6, 2.6]) {
          const spot = new THREE.SpotLight("#fff3d6", 4.5, 9, 0.45, 0.6);
          spot.position.set(x * tableScale, ceiling - 0.2, z * tableScale);
          spot.target.position.set(0, 0, 0);
          this.scene.add(spot, spot.target);
        }
    } else {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.05, 2.1), trim);
      shelf.position.set(-width + 0.42, floorY + 0.525, -1.4);
      this.scene.add(shelf);
      const plant = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.85, 12),
        new THREE.MeshStandardMaterial({ color: "#3d6a4c", roughness: 1 }),
      );
      plant.position.set(width - 0.6, floorY + 0.425, 1.6);
      this.scene.add(plant);
    }
  }

  private setupBalls(balls: PoolBall[]) {
    const party = this.latestView?.mode === "party";
    const specials = new Map(
      (this.latestView?.party?.specials ?? []).map((special) => [
        special.id,
        special.kind,
      ]),
    );
    for (const ball of balls) {
      const texture = ballTexture(
        ball.id,
        !party,
        specials.get(ball.id),
      );
      const material = new THREE.MeshPhysicalMaterial({
        map: texture,
        color: "#f7f7f5",
        roughness: 0.19,
        metalness: 0,
        clearcoat: 0.85,
        clearcoatRoughness: this.club ? 0.105 : 0.16,
        envMapIntensity: this.club ? 0.8 : 2.2,
        ior: 1.5,
      });
      const mesh = new THREE.Mesh(this.ballGeometry, material);
      mesh.castShadow = true;
      mesh.visible = !ball.pocketed;
      mesh.position.set(ball.x, ballRadius, ball.y);
      mesh.quaternion.copy(ballFront);
      if (ball.rotation) {
        mesh.quaternion.multiply(
          new THREE.Quaternion(
            ball.rotation.x,
            ball.rotation.y,
            ball.rotation.z,
            ball.rotation.w,
          ),
        );
      }
      this.scene.add(mesh);
      this.balls.set(ball.id, mesh);
      if (!ball.pocketed) this.previous.set(ball.id, { x: ball.x, y: ball.y });
    }
  }

  private setupCue() {
    const brass = new THREE.MeshStandardMaterial({
      color: "#c99a55",
      metalness: 0.65,
      roughness: 0.3,
    });
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.006, 0.011, cueLength, 16),
      new THREE.MeshStandardMaterial({ color: "#dcb982", roughness: 0.36 }),
    );
    shaft.position.y = -cueLength / 2;
    shaft.castShadow = true;
    const wrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0146, 0.0158, 0.16, 16),
      new THREE.MeshStandardMaterial({ color: "#263238", roughness: 0.74 }),
    );
    wrap.position.y = -cueLength + 0.16;
    wrap.castShadow = true;
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.013, 0.013, 0.012, 16),
      brass,
    );
    collar.position.y = -cueLength + 0.075;
    const butt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.011, 0.014, 0.18, 16),
      new THREE.MeshStandardMaterial({ color: "#4a2a1c", roughness: 0.5 }),
    );
    butt.position.y = -cueLength - 0.09;
    butt.castShadow = true;
    const ferrule = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0075, 0.0078, 0.032, 12),
      new THREE.MeshStandardMaterial({ color: "#f5f1e6", roughness: 0.5 }),
    );
    ferrule.position.y = -0.028;
    const tip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0068, 0.0068, 0.01, 12),
      new THREE.MeshStandardMaterial({ color: "#5b8fc7", roughness: 0.62 }),
    );
    tip.position.y = -0.007;
    this.cue.add(shaft, wrap, collar, butt, ferrule, tip);
    this.cue.visible = false;
    this.scene.add(this.cue);
  }

  private applyBallPositions(balls: PoolBall[]) {
    const active = new Set(
      balls.filter((ball) => !ball.pocketed).map((ball) => ball.id),
    );
    for (const [id, mesh] of this.balls) {
      if (!active.has(id)) {
        this.previous.delete(id);
        if (!this.drops.has(id)) mesh.visible = false;
      }
    }
    for (const ball of balls) {
      if (ball.pocketed) continue;
      const mesh = this.balls.get(ball.id);
      if (!mesh) continue;
      if (this.drops.delete(ball.id)) mesh.scale.setScalar(1);
      mesh.visible = true;
      const previous = this.previous.get(ball.id),
        dx = previous ? ball.x - previous.x : 0,
        dz = previous ? ball.y - previous.y : 0,
        distance = Math.hypot(dx, dz);
      if (ball.rotation) {
        mesh.quaternion.copy(ballFront).multiply(
          new THREE.Quaternion(
            ball.rotation.x,
            ball.rotation.y,
            ball.rotation.z,
            ball.rotation.w,
          ),
        );
      } else if (distance > 0.0001 && distance < 0.4) {
        const axis = new THREE.Vector3(dz, 0, -dx).normalize();
        mesh.rotateOnWorldAxis(axis, distance / ballRadius);
      }
      mesh.position.set(ball.x, ballRadius + (ball.z ?? 0), ball.y);
      this.previous.set(ball.id, { x: ball.x, y: ball.y });
    }
  }

  update(view: PoolView) {
    if (this.status.phase === "error") return;
    this.latestView = view;
    if (this.playing) return;
    this.applyBallPositions(view.balls);
  }

  playShot(
    shot: PoolShot,
    shotNumber: number,
    startedAt = performance.now(),
    leadIn = 0,
  ) {
    if (this.status.phase === "error" || this.playShotNumber === shotNumber)
      return;
    this.playShotNumber = shotNumber;
    this.playing = shot;
    this.playStarted = startedAt;
    const now = performance.now();
    const localCueElapsed =
      this.strikeAt > 0
        ? Math.min(leadIn, Math.max(0, now - this.strikeAt))
        : 0;
    this.leadInCue =
      leadIn > 0 && now < startedAt
        ? {
            cue: shot.cueBefore,
            aim: shot.aim,
            power: shot.power,
            elevation: shot.elevation ?? 0,
            startedAt: startedAt - leadIn - localCueElapsed,
            duration: leadIn,
          }
        : null;
    this.playedPockets.clear();
    this.playedImpacts.clear();
    const initial =
      ((performance.now() - startedAt) / 1000) * POOL_PLAYBACK_RATE;
    const time = initial * 1000;
    for (const pocket of shot.pocketed)
      if (pocket.t <= time) this.playedPockets.add(pocket.id);
    for (let index = 0; index < (shot.impacts?.length ?? 0); index++)
      if (shot.impacts[index].t <= time) this.playedImpacts.add(index);
    for (const mesh of this.balls.values()) mesh.scale.setScalar(1);
    this.drops.clear();
    this.cue.visible = !!this.leadInCue;
    this.aimLine.visible = false;
    this.aimShadow.visible = false;
    this.ghost.visible = false;
    this.applyBallPositions(interpolateBalls(shot, initial));
    if (this.leadInCue) this.updateLeadIn(performance.now());
  }

  updateAim(aim: PoolSceneAim) {
    if (this.status.phase === "error") return;
    this.aim = aim;
    if (
      !this.playing &&
      this.strikeAt > 0 &&
      performance.now() - this.strikeAt > POOL_STRIKE_MS + 60
    ) {
      this.strikeAt = 0;
      this.strikePower = 0;
    }
    this.applyAim();
  }

  strike(power: number, aim = this.aim.aim, elevation = this.aim.elevation) {
    if (this.status.phase === "error") return;
    this.strikePower = power;
    this.strikeAt = performance.now();
    if (this.aim.cue) {
      this.aim = { ...this.aim, aim, elevation, power };
    }
    this.applyCueTransform(performance.now());
  }

  private applyAim() {
    if (this.leadInCue && performance.now() < this.playStarted) {
      this.cue.visible = true;
      this.aimLine.visible = false;
      this.aimShadow.visible = false;
      this.ghost.visible = false;
      return;
    }
    const { cue, aim, power, prediction, visible } = this.aim;
    const show = visible && !!cue && !this.playing;
    this.cue.visible = show;
    this.aimLine.visible = false;
    this.aimShadow.visible = false;
    this.ghost.visible = false;
    if (!cue) return;
    if (show) {
      const cueBall = this.balls.get(0);
      if (cueBall) {
        cueBall.visible = true;
        cueBall.position.set(cue.x, ballRadius, cue.y);
        this.previous.set(0, { x: cue.x, y: cue.y });
      }
    }
    this.applyAimLine(cue, aim, power, prediction, show);
    if (show) this.applyCueTransform(performance.now());
  }

  private applyAimLine(
    cue: PoolPoint,
    aim: number,
    power: number,
    prediction: PoolPrediction | null,
    visible: boolean,
  ) {
    if (!visible) return;
    if (prediction) {
      const showPath = prediction.cue.length > 1;
      setLinePoints(this.aimShadow, prediction.cue);
      this.aimShadow.visible = showPath;
      setLinePoints(this.aimLine, prediction.cue);
      this.aimLine.material.opacity = 0.84;
      this.aimLine.visible = showPath;
      if (prediction.ghost) {
        this.ghost.position.set(
          prediction.ghost.x,
          ballRadius,
          prediction.ghost.y,
        );
        this.ghost.visible = true;
      }
      return;
    }
    const direction = new THREE.Vector3(Math.cos(aim), 0, Math.sin(aim));
    const start = ballRadius * 1.08;
    const end = 0.34 + power * 0.36;
    const points = [
      {
        x: cue.x + direction.x * start,
        y: cue.y + direction.z * start,
      },
      {
        x: cue.x + direction.x * end,
        y: cue.y + direction.z * end,
      },
    ];
    setLinePoints(this.aimShadow, points);
    this.aimShadow.visible = true;
    setLinePoints(this.aimLine, points);
    this.aimLine.material.opacity = 0.46 + power * 0.24;
    this.aimLine.visible = true;
  }

  private applyCuePose(
    cue: PoolPoint,
    aim: number,
    power: number,
    progress: number,
    elevation: number,
  ) {
    const pulled = ballRadius * 1.35 + power * 0.42;
    const tipDistance = pulled + (ballRadius * 1.01 - pulled) * progress;
    const direction = new THREE.Vector3(Math.cos(aim), 0, Math.sin(aim));
    const tilt = elevationAngle(elevation);
    const tipDirection = new THREE.Vector3(
      direction.x * Math.cos(tilt),
      -Math.sin(tilt),
      direction.z * Math.cos(tilt),
    ).normalize();
    this.cue.position.set(
      cue.x - direction.x * tipDistance,
      ballRadius + 0.008,
      cue.y - direction.z * tipDistance,
    );
    this.cue.quaternion.setFromUnitVectors(up, tipDirection);
  }

  private applyCueTransform(now: number) {
    const cue = this.aim.cue;
    if (!cue || !this.cue.visible || this.playing) return;
    const progress =
      this.strikeAt > 0 && this.strikePower > 0
        ? Math.min(1, (now - this.strikeAt) / POOL_STRIKE_MS)
        : 0;
    const power = this.strikeAt > 0 ? this.strikePower : this.aim.power;
    this.applyCuePose(cue, this.aim.aim, power, progress, this.aim.elevation);
  }

  private updateLeadIn(now: number) {
    const lead = this.leadInCue;
    if (!lead) return;
    if (now >= this.playStarted) {
      this.leadInCue = null;
      this.cue.visible = false;
      this.options.onCueStrike?.(lead.power);
      return;
    }
    const progress = Math.min(
      1,
      Math.max(0, (now - lead.startedAt) / lead.duration),
    );
    this.cue.visible = true;
    this.applyCuePose(lead.cue, lead.aim, lead.power, progress, lead.elevation);
  }

  private pointerRay(clientX: number, clientY: number) {
    const canvas = this.host3d?.canvas;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const pointer = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(pointer, this.camera);
    return this.raycaster;
  }

  ballAt(clientX: number, clientY: number): number | null {
    const ray = this.pointerRay(clientX, clientY);
    if (!ray) return null;
    const visible = [...this.balls.values()].filter((mesh) => mesh.visible);
    for (const mesh of visible) mesh.updateWorldMatrix(true, false);
    const hit = ray.intersectObjects(visible, false)[0];
    if (hit) for (const [id, mesh] of this.balls) if (mesh === hit.object) return id;
    return null;
  }

  pointAt(clientX: number, clientY: number): PoolPoint | null {
    const point = new THREE.Vector3();
    return this.pointerRay(clientX, clientY)?.ray.intersectPlane(this.plane, point)
      ? { x: point.x, y: point.z }
      : null;
  }

  setCursor(cursor: PoolCursor) {
    if (!this.host3d) return;
    this.host3d.canvas.style.cursor =
      cursor === "default" ? "crosshair" : cursor;
  }

  setInputMode(mode: PoolSceneInputMode) {
    if (!this.controls) return;
    this.controls.mouseButtons.LEFT =
      mode === "orbit" ? THREE.MOUSE.ROTATE : null;
    this.controls.touches.ONE = mode === "orbit" ? THREE.TOUCH.ROTATE : null;
    this.controls.enableRotate = true;
  }

  resetCamera() {
    this.userOrbited = false;
    this.frameCamera(false);
    this.resetting = true;
  }

  setOverlayHud(overlay: boolean) {
    if (this.overlayHud === overlay) return;
    this.overlayHud = overlay;
    this.frameCamera(false);
  }

  private frameCamera(initial: boolean) {
    if (!this.controls || !this.width || !this.height) return;
    const scale = this.tableWidth / standardPoolLayout.table.width;
    const aspect = this.width / this.height;
    const pitch = THREE.MathUtils.degToRad(
      aspect < 1 ? 62 : this.height < 520 ? 38 : 48,
    );
    const target = new THREE.Vector3(0, 0.02, 0);
    const yaw = aspect < 1 ? Math.PI / 2 : 0;
    const direction = new THREE.Vector3(
      Math.sin(yaw) * Math.cos(pitch),
      Math.sin(pitch),
      Math.cos(yaw) * Math.cos(pitch),
    );
    const cornerMarginX = 0.92;
    const pocketMarginX = 0.9;
    const marginTop = 0.8;
    const bottomInset = this.overlayHud
      ? Math.min(72, this.height * 0.24)
      : Math.min(8, this.height * 0.04);
    const marginBottom = Math.max(-1 + (bottomInset / this.height) * 2, -0.8);
    const pad = 0.065 * scale;
    const halfWidth = this.tableWidth / 2 + pad;
    const halfHeight = this.tableHeight / 2 + pad;
    const corners = (
      [
        [-halfWidth, halfHeight],
        [halfWidth, halfHeight],
        [-halfWidth, -halfHeight],
        [halfWidth, -halfHeight],
      ] as const
    ).map(([x, z]) => new THREE.Vector3(x, 0.04, z));
    const pockets = this.layout.pockets.map(
      (pocket) => new THREE.Vector3(pocket.x, 0.02, pocket.y),
    );
    const fitPoints = [
      ...corners.map((point) => ({ point, maxX: cornerMarginX })),
      ...pockets.map((point) => ({ point, maxX: pocketMarginX })),
    ];
    const previousPosition = this.camera.position.clone();
    const previousTarget = this.controls.target.clone();
    this.camera.aspect = aspect;
    const fits = (distance: number) => {
      this.camera.position.copy(target).addScaledVector(direction, distance);
      this.camera.lookAt(target);
      this.camera.updateProjectionMatrix();
      this.camera.updateMatrixWorld();
      return fitPoints.every(({ point: fitPoint, maxX }) => {
        const point = fitPoint.clone().project(this.camera);
        return (
          Math.abs(point.x) <= maxX &&
          point.y <= marginTop &&
          point.y >= marginBottom
        );
      });
    };
    let near = Math.max(0.5 * scale, 0.2);
    let far = 8 * scale;
    if (!fits(far)) return;
    for (let step = 0; step < 24; step++) {
      const middle = (near + far) / 2;
      if (fits(middle)) far = middle;
      else near = middle;
    }
    this.homeTarget.copy(target);
    this.homePosition.copy(target).addScaledVector(direction, far);
    this.controls.minDistance = Math.max(0.4 * scale, far * 0.52);
    this.controls.maxDistance = Math.max(far * 2.2, 3 * scale);
    if (initial || !this.userOrbited) {
      this.camera.position.copy(this.homePosition);
      this.controls.target.copy(target);
      this.controls.update();
    } else {
      this.camera.position.copy(previousPosition);
      this.controls.target.copy(previousTarget);
      this.controls.update();
    }
  }

  metrics(): PoolSceneMetrics {
    const canvas = this.host3d?.canvas;
    const target = this.controls?.target;
    let objects = 0;
    this.scene.traverse(() => {
      objects += 1;
    });
    return {
      phase: this.status.phase,
      message: this.status.message,
      width: this.width,
      height: this.height,
      canvas: {
        width: canvas?.clientWidth ?? 0,
        height: canvas?.clientHeight ?? 0,
      },
      devicePixelRatio:
        typeof devicePixelRatio === "number" ? devicePixelRatio : 1,
      rendererPixelRatio: this.host3d?.pixelRatio ?? 1,
      webgl: this.host3d?.webglVersion ?? "WebGL1",
      calls: this.host3d?.renderCalls ?? 0,
      triangles: this.host3d?.renderTriangles ?? 0,
      objects,
      balls: this.balls.size,
      lastResize: this.lastResize,
      camera: {
        x: this.camera.position.x,
        y: this.camera.position.y,
        z: this.camera.position.z,
        target: { x: target?.x ?? 0, y: target?.y ?? 0, z: target?.z ?? 0 },
        fov: this.camera.fov,
        aspect: this.camera.aspect,
      },
      fps: this.fps,
    };
  }

  private frame = (now: number) => {
    if (this.lastFrameAt)
      this.fps = 1000 / Math.max(1, now - this.lastFrameAt);
    this.lastFrameAt = now;
    this.playback(now);
    this.updateLeadIn(now);
    this.updateDrops(now);
    this.contacts?.update();
    this.followCamera();
    this.applyCueTransform(now);
    this.controls?.update();
    this.clampCamera();
  };

  private playback(now: number) {
    const shot = this.playing;
    if (!shot) return;
    const elapsed = ((now - this.playStarted) / 1000) * POOL_PLAYBACK_RATE;
    const time = elapsed * 1000;
    for (const pocket of shot.pocketed) {
      if (pocket.t <= time && !this.playedPockets.has(pocket.id)) {
        this.playedPockets.add(pocket.id);
        const mesh = this.balls.get(pocket.id);
        if (mesh) {
          const from = { x: mesh.position.x, y: mesh.position.z };
          const nearest = this.layout.pockets.reduce(
            (best, candidate) =>
              Math.hypot(candidate.x - from.x, candidate.y - from.y) <
              Math.hypot(best.x - from.x, best.y - from.y)
                ? candidate
                : best,
            this.layout.pockets[0],
          );
          this.drops.set(pocket.id, {
            started: now,
            from,
            pocket: { x: nearest.x, y: nearest.y },
          });
          mesh.visible = true;
        }
        this.options.onPocket?.(pocket.id);
      }
    }
    for (let index = 0; index < (shot.impacts?.length ?? 0); index++) {
      const impact = shot.impacts[index];
      if (impact.t <= time && !this.playedImpacts.has(index)) {
        this.playedImpacts.add(index);
        this.options.onImpact?.(impact.kind, impact.intensity);
      }
    }
    this.applyBallPositions(interpolateBalls(shot, elapsed));
    const last = shot.frames.at(-1)?.t ?? 0;
    if (elapsed * 1000 < last) return;
    this.playing = null;
    this.leadInCue = null;
    this.cue.visible = false;
    this.strikeAt = 0;
    this.strikePower = 0;
    this.applyBallPositions(this.latestView?.balls ?? shot.finalBalls);
    this.applyAim();
    this.options.onShotEnd?.();
  }

  private updateDrops(now: number) {
    for (const [id, drop] of this.drops) {
      const mesh = this.balls.get(id);
      if (!mesh) {
        this.drops.delete(id);
        continue;
      }
      const elapsed = now - drop.started;
      const settle = Math.min(1, elapsed / 90);
      const ease = settle * settle * (3 - 2 * settle);
      const fall = Math.max(0, elapsed - 20) / 1000;
      const y = ballRadius - 0.5 * 5.4 * fall * fall;
      mesh.visible = true;
      mesh.position.x = drop.from.x + (drop.pocket.x - drop.from.x) * ease;
      mesh.position.z = drop.from.y + (drop.pocket.y - drop.from.y) * ease;
      mesh.position.y = y;
      if (y <= -0.058) {
        mesh.visible = false;
        mesh.position.y = ballRadius;
        this.drops.delete(id);
      }
    }
  }

  private followCamera() {
    if (!this.resetting || !this.controls) return;
    this.camera.position.lerp(this.homePosition, 0.16);
    this.controls.target.lerp(this.homeTarget, 0.16);
    if (
      this.camera.position.distanceTo(this.homePosition) < 0.003 &&
      this.controls.target.distanceTo(this.homeTarget) < 0.003
    ) {
      this.camera.position.copy(this.homePosition);
      this.controls.target.copy(this.homeTarget);
      this.resetting = false;
    }
  }

  destroy() {
    this.host3d?.destroy();
    this.host3d = undefined;
    this.controls?.dispose();
    this.controls = undefined;
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    this.scene.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) geometries.add(mesh.geometry);
      const attached = Array.isArray(mesh.material)
        ? mesh.material
        : mesh.material
          ? [mesh.material]
          : [];
      for (const material of attached) {
        materials.add(material);
        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture) textures.add(value);
        }
      }
    });
    for (const geometry of geometries) geometry.dispose();
    for (const texture of textures) texture.dispose();
    for (const material of materials) material.dispose();
    this.contacts?.mesh.dispose();
    this.contacts = undefined;
    this.balls.clear();
    this.previous.clear();
  }
}
