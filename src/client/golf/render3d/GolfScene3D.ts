import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { golfBallRadius, golfCupRadius } from "../../../domain/golf/physics";
import { golfSurfaceGeometry } from "./surface";
import { sampleGolfSurface } from "../../../domain/golf/terrain";
import type { GolfCourse, GolfPoint, GolfState } from "../../../domain/golf/types";
import {
  pixelRatioFor,
  postSettings,
  scenePalettes,
  type GolfEnvironment,
} from "../../scene3d/environment";
import {
  applyRepeat,
  grassTexture,
  sandTexture,
  waterTexture,
} from "../../scene3d/textures";
import { applyHdri, placeSceneModel } from "../../scene3d/assets";
import { createPostPipeline, type PostPipeline } from "../../scene3d/post";
import { orbitGolfOffset } from "../interaction";
import { golfLocatorPulse } from "./locator";

const ballColors = ["#f9faed", "#eda547", "#80bcee", "#f17494", "#bd9af4", "#b3dd59"];
const up = new THREE.Vector3(0, 1, 0);
const flagWidth = 1.32;
const flagHeight = 0.7;

function rgba(hex: string, alpha: number) {
  const value = parseInt(hex.slice(1), 16);
  return `rgba(${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}

function paintCloud(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  alpha: number,
) {
  context.save();
  context.translate(x, y);
  context.scale(rx, ry);
  const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0, `rgba(255, 250, 240, ${alpha})`);
  gradient.addColorStop(0.55, `rgba(255, 248, 235, ${alpha * 0.5})`);
  gradient.addColorStop(1, "rgba(255, 248, 235, 0)");
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(0, 0, 1, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

export type GolfSceneStatus = { phase: "loading" | "ready" | "error"; message?: string };
export type GolfSceneInputMode = "aim" | "orbit";

export class GolfScene3D {
  private lowQuality =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 0.05, 60);
  private controls?: OrbitControls;
  private observer?: ResizeObserver;
  private host: HTMLElement;
  private environment: GolfEnvironment;
  private palette;
  private balls = new Map<number, THREE.Mesh>();
  private rings = new Map<number, THREE.Mesh>();
  private activeActor = 0;
  private reducedMotion = false;
  private appReduced = false;
  private detachMotion?: () => void;
  private group = new THREE.Group();
  private ground?: THREE.Mesh;
  private aim = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({
      color: "#fff6c9",
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: false,
    }),
  );
  private aimTarget = new THREE.Mesh(
    new THREE.RingGeometry(0.12, 0.21, 24),
    new THREE.MeshBasicMaterial({
      color: "#fff6c9",
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: false,
    }),
  );
  private status: GolfSceneStatus = { phase: "loading" };
  private running = true;
  private post?: PostPipeline;
  private follow: GolfPoint | null = null;
  private keys = new Set<string>();
  private cameraYaw = 0;
  private panOffset = new THREE.Vector3();
  private lastTick = 0;
  private elapsed = 0;
  private flag?: THREE.Mesh;
  private detachKeyboard?: () => void;
  private grass = applyRepeat(grassTexture(), 8, 5);
  private sand = applyRepeat(sandTexture(), 3);
  private water = applyRepeat(waterTexture(), 3);

  constructor(
    host: HTMLElement,
    environment: GolfEnvironment,
    private course: GolfCourse,
    private onStatus?: (status: GolfSceneStatus) => void,
    private quality: import("../../scene3d/environment").Scene3dQuality = "balanced",
    private hole = 0,
  ) {
    this.host = host;
    this.environment = environment;
    this.palette = scenePalettes[environment];
    this.applySky();
    const span = Math.max(this.course.width, this.course.height);
    this.scene.fog = new THREE.Fog(this.palette.fog, span * 1.1, span * 3.1);
    this.camera.far = span * 7;
    this.camera.updateProjectionMatrix();
    this.scene.add(this.group);
    const canvas = document.createElement("canvas");
    canvas.className = "golf-3d-canvas";
    host.append(canvas);
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: !this.lowQuality,
        alpha: false,
        powerPreference: "high-performance",
      });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.0;
      canvas.addEventListener("webglcontextlost", this.handleContextLost);
      this.renderer.setPixelRatio(pixelRatioFor(this.quality));
      this.renderer.shadowMap.enabled = this.quality !== "performance";
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.camera.position.set(0, 11.5, 15.5);
      this.controls = new OrbitControls(this.camera, canvas);
      this.controls.enableDamping = true;
      this.controls.enablePan = false;
      this.controls.target.set(0, 0.2, 0);
      this.controls.minDistance = 8;
      this.controls.maxDistance = 26;
      this.controls.minPolarAngle = 0.35;
      this.controls.maxPolarAngle = 1.35;
      this.controls.update();
      this.setInputMode("aim");
      this.attachMotionPreference();
      this.attachKeyboard();
      this.frameCourse();
      this.setupLights();
      this.buildHole();
      this.aim.visible = false;
      this.aim.frustumCulled = false;
      this.aim.renderOrder = 3;
      this.aimTarget.rotation.x = -Math.PI / 2;
      this.aimTarget.visible = false;
      this.aimTarget.renderOrder = 4;
      this.scene.add(this.aim, this.aimTarget);
      const post = postSettings(this.quality);
      if (post.enabled)
        this.post = createPostPipeline(this.renderer, this.scene, this.camera, post);
      void applyHdri(this.renderer, this.scene, "sunset", {
        background: false,
        intensity: 0.1,
      });
      this.resize();
      this.observer = new ResizeObserver(() => this.resize());
      this.observer.observe(host);
      this.report("ready");
      this.tick();
    } catch (error) {
      this.fail(error);
    }
  }

  private applySky() {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 512;
    const context = canvas.getContext("2d")!;
    const palette = this.palette;
    const coast = this.environment === "coast";
    const gradient = context.createLinearGradient(0, 0, 0, 512);
    gradient.addColorStop(0, palette.sky);
    gradient.addColorStop(0.48, palette.fog);
    gradient.addColorStop(0.78, palette.ambient);
    gradient.addColorStop(1, palette.groundAccent);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 1024, 512);
    const sunX = coast ? 760 : 320;
    const sunY = 318;
    const glow = context.createRadialGradient(sunX, sunY, 6, sunX, sunY, coast ? 250 : 220);
    glow.addColorStop(0, rgba(palette.sun, coast ? 0.3 : 0.24));
    glow.addColorStop(0.32, rgba(palette.sun, coast ? 0.12 : 0.09));
    glow.addColorStop(1, rgba(palette.sun, 0));
    context.fillStyle = glow;
    context.fillRect(0, 0, 1024, 512);
    const clouds: [number, number, number, number, number][] = coast
      ? [
          [150, 108, 152, 34, 0.34],
          [330, 78, 108, 24, 0.26],
          [600, 128, 180, 38, 0.3],
          [860, 96, 122, 26, 0.24],
          [980, 172, 146, 30, 0.22],
          [80, 188, 130, 26, 0.2],
          [490, 190, 112, 22, 0.18],
        ]
      : [
          [180, 120, 170, 38, 0.2],
          [470, 90, 150, 28, 0.16],
          [730, 142, 200, 42, 0.18],
          [930, 104, 130, 26, 0.14],
          [320, 206, 140, 26, 0.12],
        ];
    for (const [x, y, rx, ry, alpha] of clouds)
      paintCloud(context, x, y, rx, ry, alpha * (coast ? 0.72 : 0.85));
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    if (this.scene.background instanceof THREE.Texture) this.scene.background.dispose();
    this.scene.background = texture;
  }

  setInputMode(mode: GolfSceneInputMode) {
    if (!this.controls) return;
    if (mode === "aim") {
      this.controls.mouseButtons.LEFT = null;
      this.controls.touches.ONE = null;
      this.controls.mouseButtons.MIDDLE = THREE.MOUSE.ROTATE;
      this.controls.mouseButtons.RIGHT = THREE.MOUSE.ROTATE;
      this.controls.touches.TWO = THREE.TOUCH.DOLLY_ROTATE;
    } else {
      this.controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
      this.controls.touches.ONE = THREE.TOUCH.ROTATE;
      this.controls.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
      this.controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;
      this.controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
    }
  }

  focusBall(point: GolfPoint | null) {
    if (point === this.follow) return;
    this.follow = point;
    if (!point) this.resetCamera();
  }

  setAppReduced(reduced: boolean) {
    this.appReduced = reduced;
  }

  private attachMotionPreference() {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function")
      return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.reducedMotion = query.matches;
    const update = (event: MediaQueryListEvent) => {
      this.reducedMotion = event.matches;
    };
    query.addEventListener?.("change", update);
    this.detachMotion = () => {
      query.removeEventListener?.("change", update);
    };
  }

  private attachKeyboard() {
    const blocked = (target: EventTarget | null) => {
      const element = target as HTMLElement | null;
      if (!element) return false;
      return /^(INPUT|TEXTAREA|SELECT)$/.test(element.tagName) || element.isContentEditable;
    };
    const down = (event: KeyboardEvent) => {
      if (blocked(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === "w" || key === "a" || key === "s" || key === "d" || key === "q" || key === "e") {
        this.keys.add(key);
        event.preventDefault();
      }
    };
    const up = (event: KeyboardEvent) => {
      this.keys.delete(event.key.toLowerCase());
    };
    const blur = () => this.keys.clear();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    this.detachKeyboard = () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }

  private applyCameraInput(delta: number) {
    if (!this.controls || this.keys.size === 0) return;
    const span = Math.max(this.course.width, this.course.height);
    const panSpeed = span * 0.42 * delta;
    const rotateSpeed = 1.3 * delta;
    const forward = new THREE.Vector3()
      .subVectors(this.controls.target, this.camera.position);
    forward.y = 0;
    if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1);
    forward.normalize();
    const right = new THREE.Vector3(-forward.z, 0, forward.x);
    const move = new THREE.Vector3();
    if (this.keys.has("w")) move.add(forward);
    if (this.keys.has("s")) move.sub(forward);
    if (this.keys.has("d")) move.add(right);
    if (this.keys.has("a")) move.sub(right);
    if (move.lengthSq() > 0) {
      move.normalize().multiplyScalar(panSpeed);
      this.camera.position.add(move);
      this.controls.target.add(move);
      this.panOffset.add(move);
    }
    const rotate = (this.keys.has("q") ? 1 : 0) - (this.keys.has("e") ? 1 : 0);
    if (rotate) {
      const pivot = this.controls.target;
      const offset = new THREE.Vector3().subVectors(this.camera.position, pivot);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotateSpeed * rotate);
      this.camera.position.copy(pivot).add(offset);
      this.cameraYaw += rotateSpeed * rotate;
    }
  }

  private frameCourse() {
    const span = Math.max(this.course.width, this.course.height);
    const aspect = this.host.clientWidth / Math.max(1, this.host.clientHeight);
    const verticalExtent = this.course.height * 0.55;
    const horizontalExtent = this.course.width * 0.55 / Math.max(0.4, aspect);
    const distance = Math.max(verticalExtent, horizontalExtent) /
      Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) + this.course.height * 0.40;
    this.camera.far = Math.max(span * 7, distance * 3);
    this.camera.updateProjectionMatrix();
    this.camera.position.set(0, distance * 0.6, distance * 0.78);
    this.controls?.target.set(0, 0.2, 0);
    this.panOffset.set(0, 0, 0);
    this.cameraYaw = 0;
    if (this.controls) {
      this.controls.minDistance = span * 0.32;
      this.controls.maxDistance = Math.max(span * 1.8 + 10, distance * 1.2);
    }
    this.controls?.update();
  }

  resetCamera() {
    this.frameCourse();
  }

  orbitBy(deltaX: number, deltaY: number) {
    if (!this.controls || (!deltaX && !deltaY)) return;
    const offset = new THREE.Vector3().subVectors(
      this.camera.position,
      this.controls.target,
    );
    const next = orbitGolfOffset(
      offset,
      deltaX,
      deltaY,
      this.host.clientHeight,
      this.controls.minPolarAngle,
      this.controls.maxPolarAngle,
    );
    offset.set(next.x, next.y, next.z);
    this.camera.position.copy(this.controls.target).add(offset);
    this.camera.lookAt(this.controls.target);
    this.controls.update();
  }

  projectPoint(point: GolfPoint, lift = 0.02): { x: number; y: number } | null {
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    if (!width || !height) return null;
    const projected = new THREE.Vector3(
      point.x - this.course.width / 2,
      this.heightAt(point.x, point.y) + lift,
      point.y - this.course.height / 2,
    );
    this.camera.updateMatrixWorld();
    projected.project(this.camera);
    if (
      !Number.isFinite(projected.x) ||
      !Number.isFinite(projected.y) ||
      projected.z < -1 ||
      projected.z > 1
    )
      return null;
    return {
      x: (projected.x * 0.5 + 0.5) * width,
      y: (-projected.y * 0.5 + 0.5) * height,
    };
  }

  private handleContextLost = (event: Event) => {
    event.preventDefault();
    this.fail(new Error("WebGL 上下文丢失"));
  };

  private report(phase: GolfSceneStatus["phase"], message?: string) {
    if (this.status.phase === phase && this.status.message === message) return;
    this.status = { phase, message };
    this.onStatus?.(this.status);
  }

  private fail(error: unknown) {
    this.dispose();
    this.report("error", error instanceof Error ? error.message : "3D 球场初始化失败");
  }

  private setupLights() {
    this.scene.add(new THREE.HemisphereLight(this.palette.sky, this.palette.ground, 0.68));
    const sun = new THREE.DirectionalLight(this.palette.sun, 3.15);
    sun.position.set(-8, 8.5, 4.5);
    sun.castShadow = this.quality !== "performance";
    const shadowSize =
      this.quality === "high" ? 2048 : this.quality === "balanced" ? 1024 : 512;
    sun.shadow.mapSize.set(shadowSize, shadowSize);
    const shadowExtent = Math.max(this.course.width, this.course.height) * 0.65;
    sun.shadow.camera.left = -shadowExtent;
    sun.shadow.camera.right = shadowExtent;
    sun.shadow.camera.top = shadowExtent;
    sun.shadow.camera.bottom = -shadowExtent;
    sun.shadow.normalBias = 0.025;
    sun.shadow.radius = 3.5;
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(this.palette.fill, 0.28);
    fill.position.set(8, 4.5, -3);
    this.scene.add(fill);
    const rim = new THREE.DirectionalLight(this.palette.sun, 0.36);
    rim.position.set(6, 4, -8);
    this.scene.add(rim);
  }

  private material(color: string, roughness = 0.9, flat = false) {
    return new THREE.MeshStandardMaterial({
      color,
      roughness,
      metalness: 0,
      flatShading: flat,
    });
  }

  private mesh(geometry: THREE.BufferGeometry, material: THREE.Material, cast = true) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.position.y = 0;
    this.group.add(mesh);
    return mesh;
  }

  private heightAt(x: number, y: number) {
    return sampleGolfSurface(this.course, { x, y }).height;
  }

  private drapedZone(
    zone: { x: number; y: number; width: number; height: number },
    color: string,
    lift: number,
    opacity = 1,
    options: {
      map?: THREE.Texture;
      roughness?: number;
      metalness?: number;
      physical?: boolean;
      clearcoat?: number;
      clearcoatRoughness?: number;
      envMapIntensity?: number;
    } = {},
  ) {
    const geometry = new THREE.PlaneGeometry(
      zone.width,
      zone.height,
      Math.max(2, Math.ceil(zone.width * 4)),
      Math.max(2, Math.ceil(zone.height * 4)),
    );
    geometry.rotateX(-Math.PI / 2);
    const vertices = geometry.attributes.position!;
    for (let vertex = 0; vertex < vertices.count; vertex++) {
      const worldX = zone.x + vertices.getX(vertex);
      const worldY = zone.y + vertices.getZ(vertex);
      vertices.setY(vertex, this.heightAt(worldX, worldY) + lift);
    }
    geometry.computeVertexNormals();
    const shared = {
      color,
      map: options.map,
      transparent: opacity < 1,
      opacity,
      envMapIntensity: options.envMapIntensity ?? 1,
    };
    const material = options.physical
      ? new THREE.MeshPhysicalMaterial({
          ...shared,
          roughness: options.roughness ?? 0.18,
          metalness: options.metalness ?? 0.05,
          clearcoat: options.clearcoat ?? 0.8,
          clearcoatRoughness: options.clearcoatRoughness ?? 0.16,
        })
      : new THREE.MeshStandardMaterial({
          ...shared,
          roughness: options.roughness ?? 0.55,
          metalness: options.metalness ?? 0.05,
        });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(
      zone.x - this.course.width / 2,
      0,
      zone.y - this.course.height / 2,
    );
    mesh.receiveShadow = true;
    this.group.add(mesh);
    return mesh;
  }

  private surfaceBox(width: number, thickness: number, depth: number, x: number, y: number) {
    if (!this.course.terrain) return new THREE.BoxGeometry(width, thickness, depth);
    const geometry = new THREE.BoxGeometry(width, thickness, depth, Math.ceil(width * 2), 1, Math.ceil(depth * 2));
    const vertices = geometry.attributes.position!;
    for (let vertex = 0; vertex < vertices.count; vertex++) {
      const height = this.heightAt(x + vertices.getX(vertex), y + vertices.getZ(vertex));
      vertices.setY(vertex, vertices.getY(vertex) + height);
    }
    geometry.computeVertexNormals();
    return geometry;
  }

  private buildHole() {
    const course = this.course;
    this.clearGroup();
    this.ground = this.mesh(
      golfSurfaceGeometry(course, this.palette.groundAccent),
      new THREE.MeshStandardMaterial({ map: this.grass, vertexColors: true, roughness: 0.92 }),
      false,
    );
    for (const wall of [
      { x: 0, y: this.course.height / 2, width: 0.3, height: this.course.height + 0.4 },
      { x: this.course.width, y: this.course.height / 2, width: 0.3, height: this.course.height + 0.4 },
      { x: this.course.width / 2, y: 0, width: this.course.width, height: 0.3 },
      { x: this.course.width / 2, y: this.course.height, width: this.course.width, height: 0.3 },
    ]) {
      const rail = this.mesh(
        this.surfaceBox(wall.width, 0.32, wall.height, wall.x, wall.y),
        this.material(this.environment === "coast" ? "#b18b60" : "#6c5238", 0.8),
      );
      rail.position.set(wall.x - this.course.width / 2, 0.12, wall.y - this.course.height / 2);
    }
    for (const bank of course.banks) {
      const mesh = this.mesh(
        this.surfaceBox(bank.width, 0.28, bank.height, bank.x, bank.y),
        this.material(this.environment === "coast" ? "#d2b28a" : "#806545", 0.85),
      );
      mesh.position.set(bank.x - this.course.width / 2, 0.1, bank.y - this.course.height / 2);
    }
    for (const zone of course.sand)
      this.drapedZone(zone, "#f5e5bc", 0.012, 1, {
        map: this.sand,
        roughness: 0.9,
        metalness: 0,
      });
    for (const zone of course.water)
      this.drapedZone(zone, "#c9effb", 0.02, 0.92, {
        map: this.water,
        roughness: 0.15,
        metalness: 0.05,
        physical: true,
        clearcoat: 0.9,
        clearcoatRoughness: 0.14,
        envMapIntensity: 0.85,
      });
    const teeElevation = this.heightAt(course.tee.x, course.tee.y);
    const cupElevation = this.heightAt(course.cup.x, course.cup.y);
    const sign = this.mesh(
      new THREE.BoxGeometry(0.05, 0.6, 0.05),
      this.material("#6f4f34", 0.9),
    );
    sign.position.set(course.tee.x - this.course.width / 2 - 0.7, 0.3 + teeElevation, course.tee.y - this.course.height / 2 - 0.4);
    const board = this.mesh(
      new THREE.BoxGeometry(0.6, 0.34, 0.04),
      this.material("#f4e7c6", 0.8),
    );
    board.position.set(course.tee.x - this.course.width / 2 - 0.7, 0.62 + teeElevation, course.tee.y - this.course.height / 2 - 0.4);
    const cup = this.mesh(new THREE.CylinderGeometry(golfCupRadius, golfCupRadius, 0.046, 32), this.material("#1c241d"));
    cup.position.set(course.cup.x - this.course.width / 2, 0.016 + cupElevation, course.cup.y - this.course.height / 2);
    const pole = this.mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.6, 12), this.material("#f0e7cf", 0.4));
    pole.position.set(course.cup.x - this.course.width / 2, 1.3 + cupElevation, course.cup.y - this.course.height / 2);
    const flagGeometry = new THREE.PlaneGeometry(flagWidth, flagHeight, 8, 3);
    flagGeometry.translate(flagWidth / 2, 0, 0);
    const flag = new THREE.Mesh(
      flagGeometry,
      new THREE.MeshStandardMaterial({
        color: "#fa6b5e",
        emissive: "#fa6b5e",
        emissiveIntensity: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.56,
      }),
    );
    flag.castShadow = true;
    flag.position.set(
      course.cup.x - this.course.width / 2,
      2.24 + cupElevation,
      course.cup.y - this.course.height / 2,
    );
    this.flag = flag;
    this.group.add(flag);
    this.buildScenery(course);
    this.balls.clear();
    this.rings.clear();
    const ringGeometry = new THREE.RingGeometry(
      golfBallRadius * 1.6,
      golfBallRadius * 2.55,
      40,
    );
    ringGeometry.rotateX(-Math.PI / 2);
    for (let index = 0; index < 8; index++) {
      const ball = this.mesh(
        new THREE.SphereGeometry(golfBallRadius, 20, 16),
        new THREE.MeshPhysicalMaterial({
          color: ballColors[index] ?? "#fff",
          ...(index === 0
            ? { emissive: ballColors[0], emissiveIntensity: 0.14 }
            : {}),
          roughness: 0.28,
          metalness: 0,
          clearcoat: 0.6,
          clearcoatRoughness: 0.16,
          envMapIntensity: 0.95,
        }),
      );
      ball.visible = false;
      this.balls.set(index, ball);
      const ring = new THREE.Mesh(
        ringGeometry,
        new THREE.MeshBasicMaterial({
          color: "#fff0bd",
          transparent: true,
          opacity: 0.46,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      ring.visible = false;
      ring.renderOrder = 2;
      this.group.add(ring);
      this.rings.set(index, ring);
    }
  }

  private clearGroup() {
    this.ground = undefined;
    this.flag = undefined;
    this.rings.clear();
    while (this.group.children.length) {
      const child = this.group.children.pop()!;
      child.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          if (Array.isArray(object.material)) object.material.forEach((item) => item.dispose());
          else object.material.dispose();
        }
      });
    }
  }

  private tree(x: number, z: number, scale = 1, base = 0, tint = 0) {
    const coast = this.environment === "coast";
    const greens = coast
      ? ["#356f52", "#407c5b", "#4a8965"]
      : ["#2b5c40", "#356a4b", "#3f7753"];
    const trunk = this.mesh(
      new THREE.CylinderGeometry(0.12 * scale, 0.18 * scale, 1.25 * scale, 8),
      this.material("#725137", 1, true),
    );
    trunk.position.set(x, base + 0.62 * scale, z);
    const tiers: [number, number, number][] = [
      [0.88, 1.55, 1.36],
      [0.68, 1.25, 2.16],
      [0.44, 0.95, 2.86],
    ];
    for (const [tier, [radius, height, lift]] of tiers.entries()) {
      const crown = this.mesh(
        new THREE.ConeGeometry(radius * scale, height * scale, 9),
        this.material(greens[(tint + tier) % greens.length]!, 0.95, true),
      );
      crown.position.set(x, lift * scale, z);
      crown.rotation.y = tint * 0.7 + tier * 0.4;
    }
  }

  private buildScenery(course: GolfCourse) {
    const coast = this.environment === "coast";
    const edge = 1.4;
    for (let index = 0; index < 8; index++) {
      const hill = this.mesh(
        new THREE.ConeGeometry(3.2 + (index % 3) * 1.1, 3.4 + (index % 2) * 1.6, 6),
        this.material(coast ? "#93b3a8" : "#587663", 1, true),
        false,
      );
      hill.position.set(-17 + index * 4.9, 0.8, -21 - (index % 3) * 2.6);
      hill.rotation.y = index * 0.9;
    }
    for (let index = 0; index < 7; index++) {
      const hill = this.mesh(
        new THREE.ConeGeometry(2.8 + (index % 3) * 0.9, 3.2 + (index % 2) * 1.4, 7),
        this.material(coast ? "#7da191" : "#486851", 1, true),
        false,
      );
      hill.position.set(-14 + index * 4.6, 1.0, -14 - (index % 3) * 2.2);
      hill.rotation.y = index * 0.6;
    }
    const halfW = course.width / 2;
    const halfH = course.height / 2;
    void placeSceneModel(this.group, "araucaria", [-halfW - 3.2, 0, -halfH - 2.4], 4.1, 0.4);
    void placeSceneModel(this.group, "ipe", [halfW + 3.2, 0, -halfH - 2.6], 3.8, -0.6);
    void placeSceneModel(this.group, "rocks", [-halfW - 2.2, 0, halfH + 2.4], 0.8, 0.2);
    let treeIndex = 0;
    const treeSpacing = Math.max(2.1, course.width / 12);
    for (let x = -halfW - 2.4; x <= halfW + 2.4; x += treeSpacing) {
      if (Math.abs(x) < 2.8) continue;
      this.tree(x, -halfH - edge - 1.2, 0.7 + (Math.abs(x) % 1.3) * 0.28, 0, treeIndex++);
      this.tree(x, halfH + edge + 2.2, 0.72 + (Math.abs(x) % 1.8) * 0.24, 0, treeIndex++);
    }
    if (course.width > 18) {
      for (const z of [-halfH * 0.35, halfH * 0.3]) {
        this.tree(-halfW - 2.8, z, 0.85, 0, treeIndex++);
        this.tree(halfW + 2.8, z, 0.85, 0, treeIndex++);
      }
    }
    const bushes: [number, number, number, number][] = [
      [-course.width / 2 - 1.8, -course.height / 2 - 0.8, 0.44, 0],
      [course.width / 2 + 1.4, -course.height / 2 - 1.1, 0.52, 1],
      [-course.width / 2 + 1.4, course.height / 2 + 0.9, 0.4, 2],
      [course.width / 2 + 2.1, course.height / 2 + 0.6, 0.56, 3],
      [-1.2, -course.height / 2 - 1.7, 0.36, 4],
      [2.0, course.height / 2 + 1.9, 0.42, 5],
    ];
    for (const [x, z, scale, variant] of bushes) {
      const bush = this.mesh(
        new THREE.IcosahedronGeometry(scale, 1),
        this.material(
          coast
            ? variant % 2
              ? "#3c7657"
              : "#478764"
            : variant % 2
              ? "#2d5f44"
              : "#37714f",
          0.95,
          true,
        ),
      );
      bush.scale.set(1.15, 0.68, 1);
      bush.position.set(x, 0.16, z);
      bush.rotation.y = variant * 1.3;
    }
    const rockSpan = Math.min(6, course.width * 0.42);
    for (let index = 0; index < 7; index++) {
      const rock = this.mesh(
        new THREE.DodecahedronGeometry(0.28 + (index % 3) * 0.1, 0),
        this.material(
          coast
            ? index % 2
              ? "#b5ad9d"
              : "#9e9788"
            : index % 2
              ? "#858b7e"
              : "#727a6e",
          1,
          true,
        ),
      );
      rock.position.set(-rockSpan + (index * rockSpan * 2) / 6, 0.18, (index % 2 ? 1 : -1) * (halfH + 1.25));
      rock.rotation.set(index, index * 0.4, 0);
    }
    if (coast) {
      const sea = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.max(130, course.width + 80), 70),
        new THREE.MeshPhysicalMaterial({
          map: this.water,
          color: "#d3f1ff",
          roughness: 0.2,
          metalness: 0.05,
          clearcoat: 0.5,
          clearcoatRoughness: 0.18,
          envMapIntensity: 0.55,
        }),
      );
      sea.rotation.x = -Math.PI / 2;
      sea.position.set(0, -0.32, -halfH - 24);
      this.group.add(sea);
      const towerX = -halfW - 3.6;
      const towerZ = -halfH - 3.2;
      const tower = this.mesh(
        new THREE.CylinderGeometry(0.55, 0.9, 4.2, 16),
        this.material("#f0e8d3", 0.8),
      );
      tower.position.set(towerX, 2.1, towerZ);
      const top = this.mesh(
        new THREE.CylinderGeometry(0.34, 0.52, 0.7, 16),
        this.material("#c76155", 0.8),
      );
      top.position.set(towerX, 4.55, towerZ);
      const light = new THREE.PointLight("#ffc978", 1.4, 8);
      light.position.set(towerX, 4.5, towerZ);
      this.group.add(light);
    } else {
      const pond = new THREE.Mesh(
        new THREE.CircleGeometry(2.4, 32),
        new THREE.MeshPhysicalMaterial({
          map: this.water,
          color: "#c4eaf7",
          roughness: 0.16,
          metalness: 0.05,
          clearcoat: 0.85,
          clearcoatRoughness: 0.15,
          envMapIntensity: 1.1,
        }),
      );
      pond.rotation.x = -Math.PI / 2;
      pond.position.set(-halfW - 4.2, 0.01, -halfH - 2.6);
      this.group.add(pond);
      const cabinX = halfW + 4.4;
      const cabinZ = -halfH - 2.8;
      const cabin = this.mesh(new THREE.BoxGeometry(2.2, 1.6, 1.8), this.material("#7b5a40", 0.9, true));
      cabin.position.set(cabinX, 0.8, cabinZ);
      const roof = this.mesh(new THREE.ConeGeometry(1.8, 1.1, 4), this.material("#5f3d2b", 0.9, true));
      roof.position.set(cabinX, 2.15, cabinZ);
      roof.rotation.y = Math.PI / 4;
      const windowGlow = new THREE.Mesh(
        new THREE.PlaneGeometry(0.42, 0.34),
        new THREE.MeshBasicMaterial({ color: "#ffd48a" }),
      );
      windowGlow.position.set(cabinX, 0.92, cabinZ + 0.91);
      this.group.add(windowGlow);
    }
  }

  private tick = () => {
    if (!this.running) return;
    const now = performance.now();
    const delta = this.lastTick ? Math.min(0.05, (now - this.lastTick) / 1000) : 0;
    this.lastTick = now;
    this.elapsed += delta;
    this.water.offset.set((this.elapsed * 0.012) % 1, (this.elapsed * 0.006) % 1);
    if (this.flag) {
      const position = this.flag.geometry.attributes.position as THREE.BufferAttribute;
      for (let index = 0; index < position.count; index++) {
        const x = position.getX(index);
        const weight = Math.max(0, x / flagWidth);
        position.setZ(
          index,
          Math.sin(this.elapsed * 3.1 + x * 5.2) * 0.06 * weight +
            Math.sin(this.elapsed * 5.7 + x * 11) * 0.018 * weight,
        );
      }
      position.needsUpdate = true;
      this.flag.geometry.computeVertexNormals();
    }
    for (const [index, ring] of this.rings) {
      if (!ring.visible) continue;
      const pulse = golfLocatorPulse(
        this.elapsed,
        this.reducedMotion || this.appReduced,
        index === this.activeActor,
      );
      ring.scale.setScalar(pulse.scale);
      (ring.material as THREE.MeshBasicMaterial).opacity = pulse.opacity;
    }
    this.applyCameraInput(delta);
    this.controls?.update();
    if (this.follow) {
      const target = new THREE.Vector3(
        this.follow.x - this.course.width / 2,
        0.35 + this.heightAt(this.follow.x, this.follow.y),
        this.follow.y - this.course.height / 2,
      ).add(this.panOffset);
      const base = new THREE.Vector3(1.8, 4.0, 5.5).applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        this.cameraYaw,
      );
      this.controls?.target.lerp(target, 0.08);
      this.camera.position.lerp(
        new THREE.Vector3(target.x + base.x, target.y + base.y, target.z + base.z),
        0.04,
      );
    }
    if (this.post) this.post.render();
    else this.renderer?.render(this.scene, this.camera);
    requestAnimationFrame(this.tick);
  };

  update(
    view: GolfState["view"],
    moving: Record<number, GolfPoint> = {},
    active = this.activeActor,
  ) {
    this.activeActor = active;
    const next = view.courses[view.hole];
    if (next && view.hole !== this.hole) {
      this.course = next;
      this.hole = view.hole;
      this.buildHole();
      this.frameCourse();
      if (this.scene.fog instanceof THREE.Fog) {
        const span = Math.max(next.width, next.height);
        this.scene.fog.near = span * 1.1;
        this.scene.fog.far = span * 3.1;
      }
    }
    const activePlayers = view.players;
    for (const [index, ball] of this.balls) {
      const player = activePlayers[index];
      const ring = this.rings.get(index);
      if (!player) {
        ball.visible = false;
        if (ring) ring.visible = false;
        continue;
      }
      const point = moving[index] ?? player.position;
      const visible = !player.sunk || !!moving[index];
      ball.visible = visible;
      ball.renderOrder = index === this.activeActor ? 5 : 1;
      const surface = sampleGolfSurface(this.course, point);
      ball.position.set(
        point.x - this.course.width / 2,
        golfBallRadius + surface.height,
        point.y - this.course.height / 2,
      );
      if (!ring) continue;
      ring.visible = visible;
      ring.renderOrder = index === this.activeActor ? 4 : 0;
      ring.position.set(
        point.x - this.course.width / 2,
        surface.height + 0.025,
        point.y - this.course.height / 2,
      );
      const normal = new THREE.Vector3(-surface.dx, 1, -surface.dy).normalize();
      ring.quaternion.setFromUnitVectors(up, normal);
    }
  }

  private updateAimRibbon(points: THREE.Vector3[]) {
    const count = points.length;
    const positions = new Float32Array(count * 6);
    for (let index = 0; index < count; index++) {
      const point = points[index]!;
      const previous = points[Math.max(0, index - 1)]!;
      const next = points[Math.min(count - 1, index + 1)]!;
      let tx = next.x - previous.x;
      let tz = next.z - previous.z;
      const length = Math.hypot(tx, tz) || 1;
      tx /= length;
      tz /= length;
      const halfWidth = 0.085 * (index === 0 ? 0.6 : 1);
      const lx = point.x - tz * halfWidth + this.course.width / 2;
      const lz = point.z + tx * halfWidth + this.course.height / 2;
      const rx = point.x + tz * halfWidth + this.course.width / 2;
      const rz = point.z - tx * halfWidth + this.course.height / 2;
      positions.set(
        [
          lx - this.course.width / 2,
          this.heightAt(lx, lz) + 0.07,
          lz - this.course.height / 2,
          rx - this.course.width / 2,
          this.heightAt(rx, rz) + 0.07,
          rz - this.course.height / 2,
        ],
        index * 6,
      );
    }
    const existing = this.aim.geometry.getAttribute("position") as
      | THREE.BufferAttribute
      | undefined;
    if (existing && existing.count === count * 2) {
      existing.copyArray(positions);
      existing.needsUpdate = true;
      return;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const triangleIndices: number[] = [];
    for (let segment = 0; segment < count - 1; segment++) {
      const base = segment * 2;
      triangleIndices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    geometry.setIndex(triangleIndices);
    this.aim.geometry.dispose();
    this.aim.geometry = geometry;
  }

  setAim(point: GolfPoint | null, aim: number, power: number, visible: boolean) {
    if (!point || !visible) {
      this.aim.visible = false;
      this.aimTarget.visible = false;
      return;
    }
    const start = 0.24;
    const length = Math.max(start + 0.2, 0.6 + power * 4);
    const points = Array.from({ length: 18 }, (_, index) => {
      const travel = start + (index * (length - start)) / 17;
      const x = point.x + Math.cos(aim) * travel;
      const y = point.y + Math.sin(aim) * travel;
      return new THREE.Vector3(x - this.course.width / 2, this.heightAt(x, y) + 0.065, y - this.course.height / 2);
    });
    this.updateAimRibbon(points);
    this.aim.visible = true;
    const end = points[points.length - 1]!;
    this.aimTarget.position.set(end.x, end.y + 0.004, end.z);
    this.aimTarget.visible = true;
  }

  setEnvironment(environment: GolfEnvironment) {
    if (environment === this.environment) return;
    this.environment = environment;
    this.palette = scenePalettes[environment];
    this.applySky();
    if (this.scene.fog instanceof THREE.Fog) this.scene.fog.color.set(this.palette.fog);
    this.buildHole();
  }

  private resize() {
    if (!this.renderer) return;
    const width = this.host.clientWidth;
    const height = this.host.clientHeight;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.post?.resize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    this.running = false;
    this.detachMotion?.();
    this.detachMotion = undefined;
    this.detachKeyboard?.();
    this.observer?.disconnect();
    this.controls?.dispose();
    this.clearGroup();
    this.aim.geometry.dispose();
    (this.aim.material as THREE.Material).dispose();
    this.aimTarget.geometry.dispose();
    (this.aimTarget.material as THREE.Material).dispose();
    this.renderer?.domElement.removeEventListener(
      "webglcontextlost",
      this.handleContextLost,
    );
    this.post?.dispose();
    this.post = undefined;
    this.renderer?.dispose();
    this.renderer?.domElement.remove();
    this.renderer = undefined;
  }

  groundPoint(clientX: number, clientY: number): GolfPoint | null {
    const rect = this.host.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const pointer = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    const ray = new THREE.Raycaster();
    this.camera.updateMatrixWorld();
    ray.setFromCamera(pointer, this.camera);
    if (this.ground) this.ground.updateWorldMatrix(true, false);
    const hit = this.ground ? ray.intersectObject(this.ground)[0]?.point : undefined;
    const point = hit ?? ray.ray.intersectPlane(new THREE.Plane(up, 0.06), new THREE.Vector3());
    if (!point) return null;
    return {
      x: point.x + this.course.width / 2,
      y: point.z + this.course.height / 2,
    };
  }
}
