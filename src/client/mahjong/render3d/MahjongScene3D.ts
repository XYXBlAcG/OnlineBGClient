import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { MahjongView } from "../../../domain/mahjong/types";
import { isTransparent } from "../../../domain/mahjong/types";
import { applyHdri } from "../../scene3d/assets";
import type { Scene3dQuality } from "../../scene3d/environment";
import { RendererHost } from "../../scene3d/host";
import { tileTexture } from "./tile-textures";

export type MahjongSceneStatus =
  | { phase: "loading"; message: string }
  | { phase: "ready"; message?: string }
  | { phase: "error"; message: string };

const FLAT = { width: 0.3, thickness: 0.18, length: 0.4 };
const STAND = { width: 0.3, height: 0.44, depth: 0.12 };
const WALL = { width: 0.3, height: 0.17, depth: 0.3 };
const RIVER_COLUMNS = 5;
const RIVER_PITCH_X = 0.32;
const RIVER_START_Z = 0.82;
const RIVER_END_Z = 1.44;
const MELD_START_X = 1.22;
const MELD_PITCH_X = 0.31;
const MELD_START_Z = 1.4;
const MELD_PITCH_Z = 0.36;
const HAND_Z = 2.25;
const OPPONENT_HAND_Z = 2.75;
const WALL_Z = 1.8;
const HAND_PITCH = 0.35;
const TABLE_HALF = 3.4;

export class MahjongScene3D {
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 0.05, 40);
  private host?: RendererHost;
  private controls?: OrbitControls;
  private content = new THREE.Group();
  private options: {
    me: number;
    quality: Scene3dQuality;
    onStatus: (status: MahjongSceneStatus) => void;
    onPick?: (tile: number) => void;
  };
  private handMeshes: THREE.Object3D[] = [];
  private selected: number[] = [];
  private pointerStart: { x: number; y: number } | null = null;
  private fittedWidth = 0;
  private fittedHeight = 0;
  private geometry: {
    flat: THREE.BoxGeometry;
    stand: THREE.BoxGeometry;
    face: THREE.PlaneGeometry;
    wall: THREE.BoxGeometry;
    ring: THREE.RingGeometry;
    strip: THREE.PlaneGeometry;
  };
  private materials = new Map<string, THREE.Material>();
  private sequence = -1;
  private status: MahjongSceneStatus = { phase: "loading", message: "正在初始化 3D 桌面" };
  private container: HTMLElement;

  constructor(
    container: HTMLElement,
    view: MahjongView,
    options: {
      me: number;
      quality: Scene3dQuality;
      onStatus: (status: MahjongSceneStatus) => void;
      onPick?: (tile: number) => void;
    },
  ) {
    this.options = options;
    this.container = container;
    this.geometry = {
      flat: new THREE.BoxGeometry(FLAT.width, FLAT.thickness, FLAT.length),
      stand: new THREE.BoxGeometry(STAND.width, STAND.height, STAND.depth),
      face: new THREE.PlaneGeometry(STAND.width, STAND.height * 1.16),
      wall: new THREE.BoxGeometry(WALL.width, WALL.height, WALL.depth),
      ring: new THREE.RingGeometry(0.15, 0.19, 32),
      strip: new THREE.PlaneGeometry(2.6, 0.08),
    };
    this.scene.background = new THREE.Color("#1a2320");
    this.scene.fog = new THREE.Fog("#1a2320", 8.5, 16);
    this.camera.position.set(0, 5.6, 4.6);
    this.setupLights();
    this.setupTable();
    const host = new RendererHost(container, {
      quality: options.quality,
      scene: this.scene,
      camera: this.camera,
      antialias: options.quality !== "performance",
      shadows: options.quality !== "performance",
      post: false,
      onContextLost: () => this.report("error", "WebGL 上下文丢失"),
      onSizePending: () => this.report("loading", "等待 3D 画布尺寸"),
      onResize: () => {
        this.fitCamera();
        this.report("ready");
      },
      onError: (error) =>
        this.report(
          "error",
          error instanceof Error ? error.message : "3D 桌面不可用",
        ),
    });
    this.host = host;
    host.canvas.addEventListener("pointerdown", this.pointerDown);
    host.canvas.addEventListener("pointerup", this.pointerUp);
    this.controls = new OrbitControls(this.camera, host.canvas);
    this.controls.target.set(0, 0.1, 0.1);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = false;
    this.controls.minDistance = 3.2;
    this.controls.maxDistance = 14;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = 1.22;
    this.controls.update();
    void applyHdri(host.renderer, this.scene, "studio", { intensity: 0.18 });
    this.scene.add(this.content);
    this.update(view);
    host.resize();
    if (this.status.phase === "error") return;
    host.start(this.frame);
  }

  update(view: MahjongView) {
    if (!this.host || view.sequence === this.sequence) return;
    this.sequence = view.sequence;
    this.build(view);
  }

  setSelected(tiles: number[]) {
    this.selected = tiles;
    for (const mesh of this.handMeshes) {
      const base = mesh.userData.base as { y: number; z: number };
      const active = tiles.includes(mesh.userData.tile);
      mesh.position.y = base.y + (active ? 0.13 : 0);
      mesh.position.z = base.z + (active ? 0.05 : 0);
    }
  }

  resetCamera() {
    this.fitCamera();
    this.controls?.update();
  }

  private fitCamera() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (!width || !height) return;
    const aspect = width / height;
    const angle = THREE.MathUtils.degToRad(52);
    const direction = new THREE.Vector3(0, Math.sin(angle), Math.cos(angle));
    const lookAt = new THREE.Vector3();
    const position = new THREE.Vector3();
    const point = new THREE.Vector3();
    const half = 14 * HAND_PITCH * 0.5;
    const tilt = 0.56;
    const handBottomZ =
      HAND_Z +
      (STAND.depth / 2) * Math.cos(tilt) -
      (STAND.height / 2) * Math.sin(tilt);
    const targetWidth = 0.76;
    const targetBottom = 0.83;
    const targetHeight = 0.18;

    const project = (x: number, y: number, z: number) => {
      point.set(x, y, z).project(this.camera);
      return { x: (point.x + 1) / 2, y: (1 - point.y) / 2 };
    };

    let bestDistance = 8;
    let bestTargetZ = 0.3;
    let bestCost = Infinity;
    const evaluate = (distance: number, targetZ: number) => {
      lookAt.set(0, targetHeight, targetZ);
      position.copy(lookAt).addScaledVector(direction, distance);
      this.camera.position.copy(position);
      this.camera.lookAt(lookAt);
      this.camera.updateMatrixWorld();
      this.camera.updateProjectionMatrix();
      const left = project(-half, 0.02, HAND_Z);
      const right = project(half, 0.02, HAND_Z);
      const handBottom = project(0, 0.004, handBottomZ);
      const plate = project(0, 0.06, 0.05);
      const widthFraction = right.x - left.x;
      const widthCost = ((widthFraction - targetWidth) / targetWidth) ** 2;
      const bottomCost = ((handBottom.y - targetBottom) / targetBottom) ** 2;
      const plateCost = ((plate.y - 0.5) / 0.5) ** 2 * 0.08;
      return widthCost + bottomCost * 4 + plateCost;
    };

    this.camera.aspect = aspect;
    this.camera.fov = 34;
    this.camera.near = 0.1;
    this.camera.far = 40;
    for (let distance = 4; distance <= 22; distance += 0.2) {
      for (let targetZ = -2; targetZ <= 3; targetZ += 0.1) {
        const cost = evaluate(distance, targetZ);
        if (cost < bestCost) {
          bestCost = cost;
          bestDistance = distance;
          bestTargetZ = targetZ;
        }
      }
    }
    const coarseDistance = bestDistance;
    const coarseTarget = bestTargetZ;
    for (
      let distance = coarseDistance - 0.3;
      distance <= coarseDistance + 0.3;
      distance += 0.04
    ) {
      for (
        let targetZ = coarseTarget - 0.12;
        targetZ <= coarseTarget + 0.12;
        targetZ += 0.02
      ) {
        const cost = evaluate(distance, targetZ);
        if (cost < bestCost) {
          bestCost = cost;
          bestDistance = distance;
          bestTargetZ = targetZ;
        }
      }
    }
    lookAt.set(0, targetHeight, bestTargetZ);
    this.camera.position.copy(lookAt).addScaledVector(direction, bestDistance);
    this.camera.lookAt(lookAt);
    this.camera.updateMatrixWorld();
    this.camera.updateProjectionMatrix();
    this.controls?.target.copy(lookAt);
    this.fittedWidth = width;
    this.fittedHeight = height;
  }

  destroy() {
    this.host?.canvas.removeEventListener("pointerdown", this.pointerDown);
    this.host?.canvas.removeEventListener("pointerup", this.pointerUp);
    this.host?.destroy();
    this.host = undefined;
    this.handMeshes = [];
    this.controls?.dispose();
    this.controls = undefined;
    this.releaseContent();
    for (const material of this.materials.values()) material.dispose();
    this.materials.clear();
    for (const geometry of Object.values(this.geometry)) geometry.dispose();
  }

  private frame = () => {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (
      width > 0 &&
      height > 0 &&
      (width !== this.fittedWidth || height !== this.fittedHeight)
    )
      this.fitCamera();
    this.controls?.update();
  };

  private pointerDown = (event: PointerEvent) => {
    this.pointerStart = { x: event.clientX, y: event.clientY };
  };

  private pointerUp = (event: PointerEvent) => {
    const start = this.pointerStart;
    this.pointerStart = null;
    if (!start || !this.options.onPick || !this.host) return;
    if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 7)
      return;
    const rect = this.host.canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, this.camera);
    const hit = raycaster.intersectObjects(this.handMeshes, true)[0];
    const tile = hit?.object.userData.tile;
    if (typeof tile === "number") this.options.onPick(tile);
  };

  private report(phase: MahjongSceneStatus["phase"], message = "") {
    const next: MahjongSceneStatus =
      phase === "ready" ? { phase } : { phase, message };
    if (
      this.status.phase === next.phase &&
      (this.status.message ?? "") === (next.message ?? "")
    )
      return;
    this.status = next;
    this.options.onStatus(next);
  }

  private material<T extends THREE.Material>(key: string, create: () => T): T {
    const cached = this.materials.get(key);
    if (cached) return cached as T;
    const material = create();
    this.materials.set(key, material);
    return material;
  }

  private side() {
    return this.material(
      "side",
      () =>
        new THREE.MeshStandardMaterial({
          color: "#f4ecd9",
          roughness: 0.55,
          emissive: "#241d12",
          emissiveIntensity: 0.12,
        }),
    );
  }

  private back() {
    return this.material(
      "back",
      () =>
        new THREE.MeshStandardMaterial({
          map: tileTexture(-1),
          roughness: 0.58,
        }),
    );
  }

  private face(tile: number, transparent: boolean) {
    return this.material(
      `face:${tile}:${transparent ? 1 : 0}`,
      () =>
        {
          const material = new THREE.MeshStandardMaterial({
            map: tileTexture(tile, transparent),
            roughness: 0.44,
          });
          material.toneMapped = false;
          return material;
        },
    );
  }

  private facePlaneMaterial(tile: number, transparent: boolean) {
    return this.material(
      `faceplane:${tile}:${transparent ? 1 : 0}`,
      () =>
        new THREE.MeshBasicMaterial({
          map: tileTexture(tile, transparent),
          toneMapped: false,
        }),
    );
  }

  private flatTile(tile: number, transparent: boolean) {
    const mesh = new THREE.Mesh(this.geometry.flat, [
      this.side(),
      this.side(),
      this.face(tile, transparent),
      this.side(),
      this.side(),
      this.side(),
    ]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private flatBack() {
    const mesh = new THREE.Mesh(this.geometry.flat, [
      this.side(),
      this.side(),
      this.back(),
      this.side(),
      this.side(),
      this.side(),
    ]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private standingBack() {
    const mesh = new THREE.Mesh(this.geometry.stand, this.back());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private standingFace(tile: number, transparent: boolean) {
    const group = new THREE.Group();
    const body = new THREE.Mesh(this.geometry.stand, this.side());
    body.castShadow = true;
    body.receiveShadow = true;
    const face = new THREE.Mesh(
      this.geometry.face,
      this.facePlaneMaterial(tile, transparent),
    );
    face.position.set(0, 0.045, STAND.depth / 2 + 0.012);
    body.userData.tile = tile;
    face.userData.tile = tile;
    group.add(body, face);
    group.rotation.x = -0.56;
    return group;
  }

  private setupLights() {
    const hemi = new THREE.HemisphereLight("#ffe9c9", "#16211d", 0.95);
    hemi.position.set(0, 6, 0);
    const key = new THREE.DirectionalLight("#fff2d8", 2.1);
    key.position.set(2.4, 5.2, 2.6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -2.8;
    key.shadow.camera.right = 2.8;
    key.shadow.camera.top = 2.8;
    key.shadow.camera.bottom = -2.8;
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 12;
    const rim = new THREE.DirectionalLight("#9fd8c2", 0.7);
    rim.position.set(-2.8, 3.4, -2.2);
    const fill = new THREE.DirectionalLight("#fff4dd", 0.28);
    fill.position.set(0, 2.4, 6);
    this.scene.add(hemi, key, rim, fill);
  }

  private setupTable() {
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(12, 64),
      new THREE.MeshStandardMaterial({ color: "#080c0a", roughness: 0.96 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.62;
    floor.receiveShadow = true;

    const wood = new THREE.MeshStandardMaterial({
      color: "#3b271a",
      roughness: 0.58,
      metalness: 0.04,
    });
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(TABLE_HALF * 2 + 0.42, 0.52, TABLE_HALF * 2 + 0.42),
      wood,
    );
    base.position.y = -0.3;
    base.receiveShadow = true;
    base.castShadow = true;

    const felt = new THREE.Mesh(
      new THREE.BoxGeometry(TABLE_HALF * 2 - 0.2, 0.13, TABLE_HALF * 2 - 0.2),
      new THREE.MeshStandardMaterial({ color: "#245a45", roughness: 0.92 }),
    );
    felt.position.y = -0.04;
    felt.receiveShadow = true;

    const disc = new THREE.Mesh(
      new THREE.RingGeometry(1.36, 1.4, 96),
      new THREE.MeshBasicMaterial({
        color: "#c7a666",
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
      }),
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.028;

    this.scene.add(floor, base, felt, disc);
  }

  private releaseContent() {
    this.handMeshes = [];
    this.content.traverse((object) => {
      if (object instanceof THREE.InstancedMesh) object.dispose();
    });
    this.content.clear();
  }

  private build(view: MahjongView) {
    this.releaseContent();
    const washizu = view.options.mode === "washizu";
    const transparentOf = (tile: number) => washizu && isTransparent(tile);
    for (let id = 0; id < 4; id++) {
      const seat = new THREE.Group();
      seat.rotation.y = (((id - this.options.me + 4) % 4) * Math.PI) / 2;
      this.buildSeat(seat, view, id, transparentOf);
      this.content.add(seat);
    }
    this.buildCenter(view, transparentOf);
  }

  private buildSeat(
    seat: THREE.Group,
    view: MahjongView,
    id: number,
    transparentOf: (tile: number) => boolean,
  ) {
    const river = view.rivers[id];
    const rows = Math.max(1, Math.ceil(river.length / RIVER_COLUMNS));
    const rowPitch = Math.min(
      0.32,
      (RIVER_END_Z - RIVER_START_Z) / Math.max(1, rows - 1),
    );
    river.forEach((tile, i) => {
      const column = i % RIVER_COLUMNS;
      const row = Math.floor(i / RIVER_COLUMNS);
      const mesh = this.flatTile(tile, transparentOf(tile));
      mesh.position.set(
        (column - (RIVER_COLUMNS - 1) / 2) * RIVER_PITCH_X,
        FLAT.thickness / 2,
        RIVER_START_Z + row * rowPitch,
      );
      seat.add(mesh);
    });
    view.melds[id].forEach((meld, m) => {
      const z = MELD_START_Z - m * MELD_PITCH_Z;
      meld.tiles.forEach((tile, j) => {
        const mesh = meld.type === "closed" ? this.flatBack() : this.flatTile(tile, transparentOf(tile));
        mesh.position.set(MELD_START_X + j * MELD_PITCH_X, FLAT.thickness / 2, z);
        mesh.rotation.y = Math.PI / 2;
        seat.add(mesh);
      });
    });
    const count = Math.min(view.hands[id].length, 14);
    const spread = (count - 1) * HAND_PITCH;
    const handZ = id === this.options.me ? HAND_Z : OPPONENT_HAND_Z;
    for (let i = 0; i < count; i++) {
      const mesh =
        id === this.options.me
          ? this.standingFace(view.hands[id][i], transparentOf(view.hands[id][i]))
          : this.standingBack();
      const y = id === this.options.me ? STAND.height * 0.52 : STAND.height / 2;
      mesh.position.set(-spread / 2 + i * HAND_PITCH, y, handZ);
      mesh.userData.tile = view.hands[id][i];
      mesh.userData.base = { y, z: handZ };
      if (id === this.options.me) this.handMeshes.push(mesh);
      seat.add(mesh);
    }
    if (id === this.options.me) {
      for (const mesh of this.handMeshes) {
        const base = mesh.userData.base as { y: number; z: number };
        const active = this.selected.includes(mesh.userData.tile);
        mesh.position.y = base.y + (active ? 0.13 : 0);
        mesh.position.z = base.z + (active ? 0.05 : 0);
      }
    }
    const pending = view.pending;
    if (pending && pending.actor === id) {
      const index = view.rivers[id].reduce(
        (found, tile, i) => (tile === pending.tile ? i : found),
        -1,
      );
      if (index >= 0) {
        const ring = new THREE.Mesh(
          this.geometry.ring,
          new THREE.MeshBasicMaterial({
            color: "#ffd27a",
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide,
          }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(
          (index % RIVER_COLUMNS - (RIVER_COLUMNS - 1) / 2) * RIVER_PITCH_X,
          FLAT.thickness + 0.004,
          RIVER_START_Z + Math.floor(index / RIVER_COLUMNS) * rowPitch,
        );
        seat.add(ring);
      }
    }
    if (view.turn === id && view.phase !== "finished") {
      const strip = new THREE.Mesh(
        this.geometry.strip,
        new THREE.MeshBasicMaterial({
          color: "#ffd27a",
          transparent: true,
          opacity: 0.45,
          side: THREE.DoubleSide,
        }),
      );
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(0, 0.012, 1.6);
      seat.add(strip);
    }
  }

  private buildCenter(
    view: MahjongView,
    transparentOf: (tile: number) => boolean,
  ) {
    const total = view.wall.length;
    const base = Math.floor(total / 4);
    const remainder = total % 4;
    for (let id = 0; id < 4; id++) {
      const k = (id - this.options.me + 4) % 4;
      const count = base + (k < remainder ? 1 : 0);
      if (count <= 0) continue;
      const pairs = Math.floor(count / 2);
      const single = count - pairs * 2;
      const mesh = new THREE.InstancedMesh(
        this.geometry.wall,
        this.back(),
        count,
      );
      const pitch = Math.min(0.235, 3.0 / Math.max(1, pairs + single));
      let index = 0;
      const matrix = new THREE.Matrix4();
      const position = new THREE.Vector3();
      const quaternion = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        (k * Math.PI) / 2,
      );
      const origin = new THREE.Vector3(0, 0, WALL_Z).applyAxisAngle(
        new THREE.Vector3(0, 1, 0),
        (k * Math.PI) / 2,
      );
      for (let p = 0; p < pairs; p++) {
        const x = (p - (pairs + single - 1) / 2) * pitch;
        for (const y of [WALL.height / 2, WALL.height * 1.5]) {
          position
            .set(x, y, 0)
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), (k * Math.PI) / 2)
            .add(origin);
          matrix.compose(position, quaternion, new THREE.Vector3(1, 1, 1));
          mesh.setMatrixAt(index++, matrix);
        }
      }
      for (let s = 0; s < single; s++) {
        const x = (pairs - (pairs + single - 1) / 2) * pitch;
        position
          .set(x, WALL.height / 2, 0)
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), (k * Math.PI) / 2)
          .add(origin);
        matrix.compose(position, quaternion, new THREE.Vector3(1, 1, 1));
        mesh.setMatrixAt(index++, matrix);
      }
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.content.add(mesh);
    }
    const riichi = view.riichi;
    if (riichi) {
      riichi.dora.forEach((tile, i) => {
        const mesh = this.flatTile(tile, transparentOf(tile));
        mesh.position.set(
          (i - (riichi.dora.length - 1) / 2) * 0.26,
          FLAT.thickness / 2,
          -0.06,
        );
        this.content.add(mesh);
      });
      for (let i = 0; i < riichi.ura.length; i++) {
        const mesh = this.flatBack();
        mesh.position.set(
          (i - (riichi.ura.length - 1) / 2) * 0.26,
          FLAT.thickness / 2,
          -0.38,
        );
        this.content.add(mesh);
      }
    }
  }
}
