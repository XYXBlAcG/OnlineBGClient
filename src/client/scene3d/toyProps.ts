import * as THREE from "three";
import {
  PropBuilder,
  ToyKit,
  propMatrix,
} from "./propKit";
import type { DioramaPlacement } from "./dioramaLayout";
import {
  alignBottom,
  extrudeXZ,
  roundedRectPoints,
} from "./toyTable";

export const CAMERA_FACING_RX = -0.87;

export interface DioramaHandle {
  group: THREE.Group;
  fitPoints: THREE.Vector3[];
  update(now: number, motion: boolean): void;
  /**
   * Editor-only incremental update: move/rotate/scale one item without
   * rebuilding the rest of the diorama. Present when built with
   * `{ editable: true }`.
   */
  moveItem?(id: string, placement: DioramaPlacement): boolean;
}

export interface DioramaBuildOptions {
  /** Keep one transformable group per prop (used by the layout editor). */
  editable?: boolean;
}

const UNIT_SPHERE = new THREE.SphereGeometry(1, 24, 16);
const UNIT_SPHERE_LO = new THREE.SphereGeometry(1, 12, 8);

export function scaleUV(
  geometry: THREE.BufferGeometry,
  su: number,
  sv: number,
): THREE.BufferGeometry {
  const uv = geometry.getAttribute("uv");
  if (uv) {
    for (let index = 0; index < uv.count; index++) {
      uv.setXY(index, uv.getX(index) * su, uv.getY(index) * sv);
    }
    uv.needsUpdate = true;
  }
  return geometry;
}

export function roundedBlock(
  width: number,
  height: number,
  depth: number,
  radius: number,
  bevel = 0.04,
): THREE.BufferGeometry {
  const cap = Math.min(bevel, height * 0.32, width * 0.2, depth * 0.2);
  const geometry = extrudeXZ(
    roundedRectPoints(
      0,
      0,
      Math.max(0.02, width - cap * 2),
      Math.max(0.02, depth - cap * 2),
      Math.max(0.01, radius - cap),
      4,
    ),
    {
      depth: Math.max(0.01, height - cap * 2),
      bevel: cap,
      bevelSize: cap,
      bevelThickness: cap,
    },
  );
  return alignBottom(geometry, 0);
}

function faceted(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.computeVertexNormals();
  return flat;
}

function part(
  builder: PropBuilder,
  parent: THREE.Matrix4,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = sx,
  sz = sx,
  flags?: { cast?: boolean; receive?: boolean; order?: number },
) {
  builder.add(
    geometry,
    material,
    parent.clone().multiply(propMatrix(x, y, z, rx, ry, rz, sx, sy, sz)),
    flags,
  );
}

function oriented(
  x: number,
  y: number,
  z: number,
  quaternion: THREE.Quaternion,
  scale = 1,
): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    quaternion,
    new THREE.Vector3(scale, scale, scale),
  );
}

function quat(rx: number, ry: number, rz: number, order: THREE.EulerOrder = "XYZ") {
  return new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, order));
}

export function propAt(x: number, z: number, ry = 0, y = 0): THREE.Matrix4 {
  return propMatrix(x, y, z, 0, ry, 0);
}

export function alignedMatrix(
  origin: THREE.Vector3,
  direction: THREE.Vector3,
  scale = 1,
): THREE.Matrix4 {
  const quaternion = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    direction.clone().normalize(),
  );
  return new THREE.Matrix4().compose(
    origin,
    quaternion,
    new THREE.Vector3(scale, scale, scale),
  );
}

function shadowQuad(
  builder: PropBuilder,
  parent: THREE.Matrix4,
  x: number,
  z: number,
  width: number,
  depth: number,
  y = 0,
) {
  builder.addShadow(x, z, width, depth, y, parent);
}

// ---------------------------------------------------------------------------
// Poolcore: tiled dipping pool with chrome ladder, rings, ball and towels
// ---------------------------------------------------------------------------

export interface PoolHandles {
  light: THREE.PointLight;
}

export function addPool(
  builder: PropBuilder,
  kit: ToyKit,
  origin: THREE.Matrix4,
): PoolHandles {
  const { mats } = kit;
  const deck = scaleUV(roundedBlock(5.8, 0.2, 5.4, 0.8, 0.04), 0.44, 0.44);
  part(builder, origin, deck, mats.tiles);
  shadowQuad(builder, origin, 0, 0, 8.2, 7.6);

  const wall = scaleUV(
    new THREE.CylinderGeometry(2.22, 2.28, 0.76, 48, 1, true),
    6.4,
    0.36,
  );
  part(builder, origin, wall, mats.tiles, 0, 0.2 + 0.38, 0);
  const innerWall = scaleUV(
    new THREE.CylinderGeometry(1.95, 1.9, 0.68, 48, 1, true),
    5.6,
    0.32,
  );
  part(builder, origin, innerWall, mats.tilesBack, 0, 0.2 + 0.34, 0);

  const coping = new THREE.TorusGeometry(2.08, 0.19, 14, 56);
  part(builder, origin, coping, mats.ceramic, 0, 0.955, 0, -Math.PI / 2, 0, 0);

  const waterline = new THREE.TorusGeometry(1.93, 0.028, 8, 56);
  part(builder, origin, waterline, mats.ceramic, 0, 0.645, 0, -Math.PI / 2, 0, 0);

  const waterGeo = new THREE.CircleGeometry(1.95, 56);
  part(builder, origin, waterGeo, mats.water, 0, 0.64, 0, -Math.PI / 2, 0, 0, 1, 1, 1, {
    cast: false,
    receive: false,
  });

  // Chrome pool ladder over the near rim
  for (const railX of [0.16, 0.84]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(railX, 1.46, 2.66),
      new THREE.Vector3(railX, 1.48, 2.46),
      new THREE.Vector3(railX, 1.16, 2.3),
      new THREE.Vector3(railX, 0.74, 2.16),
      new THREE.Vector3(railX, 0.4, 2.09),
      new THREE.Vector3(railX, 0.2, 2.06),
    ]);
    const tube = new THREE.TubeGeometry(curve, 22, 0.068, 9, false);
    part(builder, origin, tube, mats.chrome);
    const flange = new THREE.CylinderGeometry(0.1, 0.1, 0.03, 16);
    part(builder, origin, flange, mats.chrome, railX, 0.205, 2.63);
  }
  for (const rung of [
    { y: 1.06, z: 2.19 },
    { y: 0.76, z: 2.13 },
  ]) {
    const bar = new THREE.CylinderGeometry(0.045, 0.045, 0.68, 12);
    part(builder, origin, bar, mats.chrome, 0.5, rung.y, rung.z, 0, 0, Math.PI / 2);
  }

  // Floating swim ring and ball
  const ringGeo = new THREE.TorusGeometry(0.78, 0.3, 16, 40);
  part(
    builder,
    origin,
    ringGeo,
    mats.ringStripe,
    -0.72,
    0.73,
    0.32,
    -Math.PI / 2 + 0.05,
    0.4,
    0.06,
  );
  const ball = UNIT_SPHERE;
  part(builder, origin, ball, mats.ball, 0.86, 0.82, -0.92, 0.2, 0.7, 0.15, 0.66);

  // Beach ball resting on the deck
  part(builder, origin, ball, mats.ball, -2.05, 0.62, 1.88, 0.2, -0.5, 0.2, 0.42);

  // Folded towels and a rolled towel
  const towelA = roundedBlock(1.0, 0.15, 0.64, 0.09, 0.05);
  const towelB = roundedBlock(0.95, 0.14, 0.6, 0.09, 0.05);
  const towelC = roundedBlock(0.88, 0.13, 0.56, 0.09, 0.05);
  part(builder, origin, towelA, mats.teal, -2.02, 0.2, -1.72, 0, 0.12, 0);
  part(builder, origin, towelB, mats.ivory, -1.98, 0.35, -1.7, 0, 0.05, 0);
  part(builder, origin, towelC, mats.coral, -1.96, 0.49, -1.66, 0, -0.08, 0);
  const roll = new THREE.CylinderGeometry(0.17, 0.17, 0.92, 20);
  part(
    builder,
    origin,
    roll,
    mats.ivory,
    -1.95,
    0.37,
    -0.86,
    Math.PI / 2,
    0,
    0.1,
  );
  const rollBand = new THREE.CylinderGeometry(0.175, 0.175, 0.16, 20);
  part(
    builder,
    origin,
    rollBand,
    mats.teal,
    -1.95,
    0.37,
    -0.86,
    Math.PI / 2,
    0.12,
    0.1,
  );

  const light = new THREE.PointLight("#7df0e6", 1.0, 9, 2);
  light.position.set(0, 1.6, 0.4).applyMatrix4(origin);
  return { light };
}

// ---------------------------------------------------------------------------
// Superliminal: freestanding glowing doorway on a checkerboard plinth
// ---------------------------------------------------------------------------

export interface DoorwayHandles {
  light: THREE.PointLight;
}

export function addDoorway(
  builder: PropBuilder,
  kit: ToyKit,
  origin: THREE.Matrix4,
): DoorwayHandles {
  const { mats } = kit;
  const stepLow = roundedBlock(3.6, 0.22, 2.45, 0.18, 0.05);
  const stepHigh = roundedBlock(3.15, 0.2, 1.98, 0.15, 0.05);
  part(builder, origin, stepLow, mats.white, 0, 0, 0.05);
  part(builder, origin, stepHigh, mats.white, 0, 0.22, 0);
  shadowQuad(builder, origin, 0, 0.1, 5.6, 4.4);
  const floorY = 0.42;

  const checkerPlane = new THREE.PlaneGeometry(2.62, 1.36);
  part(
    builder,
    origin,
    checkerPlane,
    mats.checker,
    0,
    floorY + 0.006,
    0.06,
    -Math.PI / 2,
    0,
    0,
    1,
    1,
    1,
    { cast: false, receive: true },
  );

  const jamb = roundedBlock(0.24, 3.36, 0.48, 0.07, 0.04);
  part(builder, origin, jamb, mats.white, -1.02, floorY, 0);
  part(builder, origin, jamb, mats.white, 1.02, floorY, 0);
  const header = roundedBlock(2.28, 0.28, 0.48, 0.07, 0.04);
  part(builder, origin, header, mats.white, 0, floorY + 3.36, 0);
  const lintel = roundedBlock(2.9, 0.16, 0.6, 0.08, 0.04);
  part(builder, origin, lintel, mats.white, 0, floorY + 3.64, 0);
  const threshold = roundedBlock(1.84, 0.035, 0.5, 0.02, 0.01);
  part(builder, origin, threshold, mats.brass, 0, floorY, 0);

  const glowGeo = new THREE.PlaneGeometry(1.86, 3.36);
  part(
    builder,
    origin,
    glowGeo,
    mats.doorGlow,
    0,
    floorY + 1.68,
    -0.2,
    0,
    0,
    0,
    1,
    1,
    1,
    { cast: false, receive: false, order: 0 },
  );

  // Ajar door panel hinged on the left jamb, swung open toward the viewer
  const doorFrame = origin
    .clone()
    .multiply(propMatrix(-0.9, floorY + 0.02, 0.14, 0, -0.98, 0));
  const panel = roundedBlock(0.88, 3.28, 0.1, 0.05, 0.03);
  part(builder, doorFrame, panel, mats.white, 0.44, 0, 0);
  const inset = roundedBlock(0.62, 1.16, 0.035, 0.06, 0.012);
  part(builder, doorFrame, inset, mats.white, 0.44, 0.34, 0.055);
  part(builder, doorFrame, inset, mats.white, 0.44, 1.72, 0.055);
  const knob = UNIT_SPHERE;
  part(builder, doorFrame, knob, mats.brass, 0.77, 1.46, 0.1, 0, 0, 0, 0.075);
  const knobBase = new THREE.CylinderGeometry(0.09, 0.09, 0.03, 18);
  part(builder, doorFrame, knobBase, mats.brass, 0.77, 1.46, 0.06, Math.PI / 2, 0, 0);

  const halo = new THREE.PlaneGeometry(5.2, 4.3);
  part(
    builder,
    origin,
    halo,
    mats.halo,
    0,
    floorY + 1.8,
    -0.34,
    CAMERA_FACING_RX,
    0,
    0,
    1,
    1,
    1,
    { cast: false, receive: false, order: 4 },
  );

  const light = new THREE.PointLight("#ffd28c", 1.8, 14, 2);
  light.position.set(0, floorY + 1.9, 1.15).applyMatrix4(origin);
  return { light };
}

// ---------------------------------------------------------------------------
// Superliminal: oversized glossy chess king on a plinth with a tiny pawn
// ---------------------------------------------------------------------------

export function addChessKing(
  builder: PropBuilder,
  kit: ToyKit,
  origin: THREE.Matrix4,
) {
  const { mats } = kit;
  const plinth = roundedBlock(1.56, 0.56, 1.56, 0.22, 0.05);
  part(builder, origin, plinth, mats.white, 0, 0, 0);
  shadowQuad(builder, origin, 0, 0, 2.9, 2.9);
  const top = new THREE.PlaneGeometry(1.2, 1.2);
  part(
    builder,
    origin,
    top,
    mats.checkerSquare,
    0,
    0.566,
    0,
    -Math.PI / 2,
    0,
    0,
    1,
    1,
    1,
    { cast: false, receive: true },
  );
  const profile: [number, number][] = [
    [0, 0],
    [0.5, 0],
    [0.53, 0.1],
    [0.47, 0.2],
    [0.31, 0.3],
    [0.22, 0.46],
    [0.2, 0.98],
    [0.3, 1.1],
    [0.42, 1.2],
    [0.4, 1.32],
    [0.26, 1.42],
    [0.21, 1.6],
    [0.32, 1.78],
    [0.43, 1.9],
    [0.36, 2.0],
    [0.2, 2.06],
    [0.16, 2.12],
    [0.16, 2.2],
    [0, 2.2],
  ];
  const lathe = new THREE.LatheGeometry(
    profile.map(([radius, y]) => new THREE.Vector2(radius, y)),
    36,
  );
  const kingScale = 0.96;
  part(builder, origin, lathe, mats.white, 0, 0.56, 0, 0, 0.3, 0, kingScale);
  const crossV = roundedBlock(0.12, 0.38, 0.12, 0.04, 0.02);
  const crossH = roundedBlock(0.32, 0.11, 0.12, 0.04, 0.02);
  const crossY = 0.56 + 2.2 * kingScale;
  part(builder, origin, crossV, mats.white, 0, crossY, 0);
  part(builder, origin, crossH, mats.white, 0, crossY + 0.13, 0);

  // Tiny pawn on the felt for the scale joke
  const pawnBase = new THREE.CylinderGeometry(0.16, 0.18, 0.07, 20);
  part(builder, origin, pawnBase, mats.coral, -1.42, 0.035, 0.92);
  part(builder, origin, UNIT_SPHERE, mats.coral, -1.42, 0.28, 0.92, 0, 0, 0, 0.2, 0.23, 0.2);
  part(builder, origin, UNIT_SPHERE_LO, mats.coral, -1.42, 0.54, 0.92, 0, 0, 0, 0.095);
}

// ---------------------------------------------------------------------------
// Superliminal: red twin-bell alarm clock with ticking second hand
// ---------------------------------------------------------------------------

export interface ClockHands {
  pivot: THREE.Group;
  hour: THREE.Mesh;
  minute: THREE.Mesh;
  second: THREE.Mesh;
}

export function addAlarmClock(
  builder: PropBuilder,
  kit: ToyKit,
  origin: THREE.Matrix4,
): ClockHands {
  const { mats } = kit;
  shadowQuad(builder, origin, 0, 0, 1.9, 1.1);
  const centerY = 0.78;
  const body = new THREE.CylinderGeometry(0.62, 0.62, 0.34, 40);
  part(builder, origin, body, mats.coral, 0, centerY, 0, Math.PI / 2, 0, 0);
  const back = new THREE.CircleGeometry(0.6, 36);
  part(builder, origin, back, mats.coral, 0, centerY, -0.172, 0, Math.PI, 0);
  const rim = new THREE.TorusGeometry(0.6, 0.06, 12, 44);
  part(builder, origin, rim, mats.brass, 0, centerY, 0.165);
  const face = new THREE.CircleGeometry(0.555, 44);
  part(
    builder,
    origin,
    face,
    mats.clockFace,
    0,
    centerY,
    0.176,
    0,
    0,
    0,
    1,
    1,
    1,
    { cast: false, receive: false },
  );
  for (const [fx, fz] of [
    [-0.36, 0.2],
    [0.36, 0.2],
    [-0.36, -0.2],
    [0.36, -0.2],
  ]) {
    part(builder, origin, UNIT_SPHERE_LO, mats.brass, fx, 0.08, fz, 0, 0, 0, 0.09, 0.075, 0.09);
  }
  // Bell stems and bells
  for (const side of [-1, 1]) {
    const stem = new THREE.CylinderGeometry(0.035, 0.045, 0.2, 10);
    part(builder, origin, stem, mats.brass, side * 0.33, 1.36, 0, 0, 0, side * -0.32);
    const bell = new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    part(builder, origin, bell, mats.coral, side * 0.37, 1.35, 0, 0, 0, side * -0.28, 0.27, 0.25, 0.27);
    const bellTop = UNIT_SPHERE_LO;
    part(builder, origin, bellTop, mats.brass, side * 0.4, 1.6, 0, 0, 0, 0, 0.045);
  }
  const hammerStem = new THREE.CylinderGeometry(0.035, 0.04, 0.28, 10);
  part(builder, origin, hammerStem, mats.brass, 0, 1.46, 0);
  part(builder, origin, UNIT_SPHERE_LO, mats.brass, 0, 1.63, 0, 0, 0, 0, 0.075);
  const handle = new THREE.TorusGeometry(0.52, 0.045, 10, 28, Math.PI);
  part(builder, origin, handle, mats.brass, 0, 1.24, -0.08);
  // Face hub
  part(builder, origin, UNIT_SPHERE_LO, mats.brass, 0, centerY, 0.2, 0, 0, 0, 0.055, 0.055, 0.03);

  const pos = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  origin.decompose(pos, q, s);
  const faceWorld = new THREE.Vector3(0, centerY, 0.195).applyMatrix4(origin);
  const pivot = new THREE.Group();
  pivot.position.copy(faceWorld);
  pivot.quaternion.copy(q);
  pivot.scale.copy(s);

  const makeHand = (
    length: number,
    width: number,
    depth: number,
    material: THREE.Material,
    z: number,
  ) => {
    const geometry = new THREE.BoxGeometry(width, length, depth);
    geometry.translate(0, length / 2, 0);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.z = z;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    pivot.add(mesh);
    return mesh;
  };
  const hour = makeHand(0.29, 0.062, 0.022, mats.graphite, 0.014);
  const minute = makeHand(0.42, 0.046, 0.022, mats.graphite, 0.03);
  const second = makeHand(0.47, 0.022, 0.016, mats.coral, 0.046);
  hour.rotation.z = -Math.PI / 2 + 0.12;
  minute.rotation.z = 0.18;
  return { pivot, hour, minute, second };
}

// ---------------------------------------------------------------------------
// It Takes Two: oversized stationery — hardcover books, pencil, blocks, plant
// ---------------------------------------------------------------------------

export interface BookSpec {
  w: number;
  h: number;
  d: number;
  cover: THREE.Material;
  plate: THREE.Material;
  dx?: number;
  dz?: number;
  ry?: number;
  ribbon?: boolean;
}

export function addBook(
  builder: PropBuilder,
  kit: ToyKit,
  parent: THREE.Matrix4,
  spec: BookSpec,
) {
  const { mats } = kit;
  const { w, h, d } = spec;
  const pages = roundedBlock(w - 0.14, h - 0.08, d - 0.14, 0.05, 0.02);
  part(builder, parent, pages, mats.paperShade, 0.02, 0.04, 0);
  const bottom = roundedBlock(w, 0.07, d, 0.09, 0.03);
  part(builder, parent, bottom, spec.cover, 0, 0, 0);
  const top = roundedBlock(w, 0.07, d, 0.09, 0.03);
  part(builder, parent, top, spec.cover, 0, h - 0.07, 0);
  const spine = roundedBlock(0.13, h, d, 0.06, 0.025);
  part(builder, parent, spine, spec.cover, -w / 2 + 0.065, 0, 0);
  const plate = roundedBlock(w * 0.46, 0.024, d * 0.36, 0.07, 0.008);
  part(builder, parent, plate, spec.plate, w * 0.06, h, 0);
  const band = roundedBlock(0.15, 0.085, d + 0.02, 0.03, 0.01);
  part(builder, parent, band, spec.plate, -w / 2 + 0.068, h * 0.24, 0);
  part(builder, parent, band, spec.plate, -w / 2 + 0.068, h * 0.76 - 0.085, 0);
  if (spec.ribbon) {
    const ribbonTop = new THREE.BoxGeometry(0.085, 0.016, d * 0.62);
    part(builder, parent, ribbonTop, mats.coral, w * 0.2, h + 0.006, d * 0.06);
    const ribbonHang = new THREE.BoxGeometry(0.085, 0.36, 0.016);
    part(builder, parent, ribbonHang, mats.coral, w * 0.2, h - 0.18, d / 2 + 0.012);
  }
}

export function addBookStack(
  builder: PropBuilder,
  kit: ToyKit,
  origin: THREE.Matrix4,
  books: BookSpec[],
  shadowSize = 5,
) {
  let y = 0;
  for (const book of books) {
    const local = origin
      .clone()
      .multiply(
        propMatrix(book.dx ?? 0, y, book.dz ?? 0, 0, book.ry ?? 0, 0),
      );
    addBook(builder, kit, local, book);
    y += book.h;
  }
  shadowQuad(builder, origin, 0, 0, shadowSize, shadowSize * 0.8);
  return y;
}

export function addPencil(
  builder: PropBuilder,
  kit: ToyKit,
  origin: THREE.Matrix4,
  scale = 1,
) {
  const { mats } = kit;
  const at = (y: number) =>
    origin.clone().multiply(propMatrix(0, y * scale, 0, 0, 0, 0, scale));
  const tip = faceted(new THREE.ConeGeometry(0.055, 0.18, 10));
  part(builder, at(0.09), tip, mats.graphite, 0, 0, 0, Math.PI, 0, 0);
  const wood = faceted(new THREE.ConeGeometry(0.14, 0.52, 6));
  part(builder, at(0.44), wood, mats.oak, 0, 0, 0, Math.PI, 0, 0);
  const body = faceted(new THREE.CylinderGeometry(0.14, 0.14, 2.72, 6));
  part(builder, at(0.68 + 1.36), body, mats.mustard);
  const stripe = faceted(new THREE.CylinderGeometry(0.145, 0.145, 0.24, 6));
  part(builder, at(3.12), stripe, mats.teal);
  const ferrule = new THREE.CylinderGeometry(0.152, 0.152, 0.22, 20);
  part(builder, at(3.4 + 0.11), ferrule, mats.chrome);
  const eraser = new THREE.CylinderGeometry(0.137, 0.143, 0.3, 20);
  part(builder, at(3.62 + 0.15), eraser, mats.pink);
  const eraserTop = UNIT_SPHERE_LO;
  part(builder, at(3.92), eraserTop, mats.pink, 0, 0, 0, 0, 0, 0, 0.137, 0.07, 0.137);
}

export function addBlock(
  builder: PropBuilder,
  kit: ToyKit,
  origin: THREE.Matrix4,
  size: number,
  body: THREE.Material,
  inlay: THREE.Material,
) {
  const block = roundedBlock(size, size, size, size * 0.22, size * 0.085);
  part(builder, origin, block, body);
  const disc = new THREE.CylinderGeometry(size * 0.2, size * 0.2, size * 0.035, 20);
  part(builder, origin, disc, inlay, 0, size, 0);
  const ring = new THREE.TorusGeometry(size * 0.27, size * 0.03, 6, 20);
  part(builder, origin, ring, inlay, 0, size + 0.004, 0, -Math.PI / 2, 0, 0);
}

export function addPlant(
  builder: PropBuilder,
  kit: ToyKit,
  origin: THREE.Matrix4,
  scale = 1,
  leafCount = 9,
) {
  const { mats } = kit;
  const profile: [number, number][] = [
    [0.06, 0],
    [0.36, 0],
    [0.43, 0.1],
    [0.5, 0.52],
    [0.57, 0.64],
    [0.57, 0.74],
    [0.5, 0.74],
    [0.46, 0.66],
  ];
  const pot = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r * scale, y * scale)),
    28,
  );
  part(builder, origin, pot, mats.terracotta);
  const soil = new THREE.CircleGeometry(0.47 * scale, 24);
  part(builder, origin, soil, mats.soil, 0, 0.67 * scale, 0, -Math.PI / 2, 0, 0);
  shadowQuad(builder, origin, 0, 0, 2.2 * scale, 2.2 * scale);

  const leaf = new THREE.SphereGeometry(1, 12, 8);
  leaf.scale(0.26, 0.055, 0.6);
  leaf.translate(0, 0, 0.48);
  for (let index = 0; index < leafCount; index++) {
    const angle = (index / leafCount) * Math.PI * 2 + 0.3;
    const outer = index % 2 === 0;
    const tilt = outer ? 0.62 + (index % 3) * 0.1 : 1.02 + (index % 2) * 0.12;
    const leafScale = (outer ? 1.06 : 0.86) * scale;
    const q = quat(-tilt, angle, 0, "YXZ");
    builder.add(
      leaf,
      index % 2 === 0 ? mats.leaf : mats.leafDark,
      origin.clone().multiply(oriented(0, 0.68 * scale, 0, q, leafScale)),
    );
  }
  for (let index = 0; index < 3; index++) {
    const angle = (index / 3) * Math.PI * 2 + 0.9;
    const q = quat(-1.32, angle, 0, "YXZ");
    builder.add(
      leaf,
      index % 2 === 0 ? mats.leafDark : mats.leaf,
      origin.clone().multiply(oriented(0, 0.7 * scale, 0, q, 0.6 * scale)),
    );
  }
}

// ---------------------------------------------------------------------------
// Travel desk: suitcase, compass, apple on a plinth, globe, string lights
// ---------------------------------------------------------------------------

export function addSuitcase(
  builder: PropBuilder,
  kit: ToyKit,
  origin: THREE.Matrix4,
) {
  const { mats } = kit;
  shadowQuad(builder, origin, 0, 0, 3.6, 2.6);
  const body = roundedBlock(2.62, 0.78, 1.66, 0.24, 0.1);
  part(builder, origin, body, mats.leather);
  for (const x of [-0.66, 0.66]) {
    const strapTop = roundedBlock(0.2, 0.035, 1.7, 0.02, 0.008);
    part(builder, origin, strapTop, mats.walnut, x, 0.78, 0);
    const strapFront = roundedBlock(0.2, 0.8, 0.045, 0.02, 0.008);
    part(builder, origin, strapFront, mats.walnut, x, 0, 0.845);
    const buckle = roundedBlock(0.26, 0.17, 0.07, 0.03, 0.015);
    part(builder, origin, buckle, mats.brass, x, 0.45, 0.885);
  }
  const handle = new THREE.TorusGeometry(0.32, 0.06, 10, 20, Math.PI);
  part(builder, origin, handle, mats.walnut, 0, 0.78, 0, 0, Math.PI / 2, 0);
  for (const [x, z, r] of [
    [-0.36, 0.26, 0.2],
    [-0.08, -0.28, 0.17],
    [-0.4, -0.08, 0.13],
  ]) {
    const sticker = new THREE.CylinderGeometry(r, r, 0.024, 24);
    part(builder, origin, sticker, mats.mustard, x, 0.792, z);
  }
  const sticker2 = new THREE.CylinderGeometry(0.17, 0.17, 0.024, 24);
  part(builder, origin, sticker2, mats.teal, 0.08, 0.792, 0.3);
  const frontSticker = new THREE.CylinderGeometry(0.16, 0.16, 0.024, 24);
  part(builder, origin, frontSticker, mats.coral, 0.1, 0.3, 0.84, Math.PI / 2, 0, 0);
  const cornerGuard = roundedBlock(0.24, 0.5, 0.1, 0.04, 0.02);
  for (const x of [-1.18, 1.18]) {
    part(builder, origin, cornerGuard, mats.brass, x, 0.06, 0.79);
  }
}

export function addCompass(
  builder: PropBuilder,
  kit: ToyKit,
  origin: THREE.Matrix4,
) {
  const { mats } = kit;
  shadowQuad(builder, origin, 0, 0, 1.9, 1.9);
  const body = new THREE.CylinderGeometry(0.56, 0.6, 0.14, 44);
  part(builder, origin, body, mats.brass, 0, 0.07, 0);
  const rim = new THREE.TorusGeometry(0.56, 0.05, 10, 44);
  part(builder, origin, rim, mats.brass, 0, 0.125, 0, -Math.PI / 2, 0, 0);
  const dial = new THREE.CircleGeometry(0.5, 40);
  part(builder, origin, dial, mats.dial, 0, 0.146, 0, -Math.PI / 2, 0, 0, 1, 1, 1, {
    cast: false,
    receive: false,
  });
  const needleNorth = new THREE.ConeGeometry(0.095, 0.42, 4);
  needleNorth.rotateX(Math.PI / 2);
  needleNorth.scale(1, 0.16, 1);
  part(builder, origin, needleNorth, mats.coral, 0, 0.165, 0.19);
  const needleSouth = new THREE.ConeGeometry(0.095, 0.42, 4);
  needleSouth.rotateX(-Math.PI / 2);
  needleSouth.scale(1, 0.16, 1);
  part(builder, origin, needleSouth, mats.navy, 0, 0.165, -0.19);
  part(builder, origin, UNIT_SPHERE_LO, mats.brass, 0, 0.18, 0, 0, 0, 0, 0.065, 0.045, 0.065);
  const loop = new THREE.TorusGeometry(0.13, 0.035, 8, 20);
  part(builder, origin, loop, mats.brass, 0.68, 0.08, 0, -Math.PI / 2, 0, 0);
}

export function addApplePlinth(
  builder: PropBuilder,
  kit: ToyKit,
  origin: THREE.Matrix4,
) {
  const { mats } = kit;
  shadowQuad(builder, origin, 0, 0, 2.6, 2.6);
  const plinth = roundedBlock(1.4, 0.86, 1.4, 0.18, 0.05);
  part(builder, origin, plinth, mats.white, 0, 0, 0);
  const top = new THREE.PlaneGeometry(1.16, 1.16);
  part(
    builder,
    origin,
    top,
    mats.checkerSquare,
    0,
    0.866,
    0,
    -Math.PI / 2,
    0,
    0,
    1,
    1,
    1,
    { cast: false, receive: true },
  );
  const plaque = roundedBlock(0.42, 0.18, 0.03, 0.02, 0.008);
  part(builder, origin, plaque, mats.brass, 0, 0.46, 0.705);
  const apple = UNIT_SPHERE;
  part(builder, origin, apple, mats.coral, 0, 1.22, 0, 0, 0, 0, 0.44, 0.41, 0.44);
  const stem = new THREE.CylinderGeometry(0.026, 0.036, 0.2, 8);
  part(builder, origin, stem, mats.walnut, 0.01, 1.68, 0, 0.22, 0, -0.1);
  const leaf = new THREE.SphereGeometry(1, 12, 6);
  leaf.scale(0.16, 0.026, 0.29);
  part(builder, origin, leaf, mats.leaf, 0.2, 1.72, 0.02, 0, 0.6, -0.35);
}

export interface GlobeHandles {
  pivot: THREE.Group;
  baseQuat: THREE.Quaternion;
  radius: number;
}

export function addGlobe(
  builder: PropBuilder,
  kit: ToyKit,
  origin: THREE.Matrix4,
  radius = 0.95,
): GlobeHandles {
  const { mats } = kit;
  shadowQuad(builder, origin, 0, 0, 2.8, 2.8);
  const base = new THREE.CylinderGeometry(0.54, 0.62, 0.12, 32);
  part(builder, origin, base, mats.walnut, 0, 0.06, 0);
  const footRing = new THREE.TorusGeometry(0.5, 0.045, 8, 32);
  part(builder, origin, footRing, mats.brass, 0, 0.12, 0, -Math.PI / 2, 0, 0);
  const stem = new THREE.CylinderGeometry(0.11, 0.17, 0.36, 20);
  part(builder, origin, stem, mats.walnut, 0, 0.3, 0);
  const cup = new THREE.CylinderGeometry(0.28, 0.15, 0.16, 22);
  part(builder, origin, cup, mats.walnut, 0, 0.54, 0);
  const centerY = 0.62 + radius + 0.06;
  const tilt = 0.41;
  const ringTilt = origin.clone().multiply(propMatrix(0, centerY, 0, 0, 0, tilt));
  const ring = new THREE.TorusGeometry(radius + 0.1, 0.052, 10, 48);
  part(builder, ringTilt, ring, mats.brass);
  const axisPin = new THREE.CylinderGeometry(0.05, 0.05, 0.26, 12);
  part(builder, ringTilt, axisPin, mats.brass, 0, radius + 0.17, 0);
  part(builder, ringTilt, axisPin, mats.brass, 0, -(radius + 0.17), 0);

  const pos = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  origin.decompose(pos, q, s);
  const baseQuat = q.clone().multiply(quat(0, 0, tilt));
  const pivot = new THREE.Group();
  pivot.position.copy(new THREE.Vector3(0, centerY, 0).applyMatrix4(origin));
  pivot.quaternion.copy(baseQuat);
  pivot.scale.copy(s);
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 40, 26),
    mats.globe,
  );
  sphere.rotation.y = 0.7;
  sphere.castShadow = true;
  sphere.receiveShadow = true;
  pivot.add(sphere);
  return { pivot, baseQuat, radius };
}

export function addStringLights(
  builder: PropBuilder,
  kit: ToyKit,
  from: [number, number, number],
  to: [number, number, number],
  count: number,
  sag: number,
  via?: [number, number, number][],
) {
  const { mats } = kit;
  const start = new THREE.Vector3(...from);
  const end = new THREE.Vector3(...to);
  const bowed = Boolean(via && via.length > 0);
  const curve = bowed
    ? new THREE.CatmullRomCurve3(
        [start, ...(via ?? []).map((point) => new THREE.Vector3(...point)), end],
        false,
        "centripetal",
      )
    : null;
  const sample = (t: number) => {
    if (curve) return curve.getPointAt(t);
    return new THREE.Vector3().lerpVectors(start, end, t).setY(
      THREE.MathUtils.lerp(start.y, end.y, t) - sag * 4 * t * (1 - t),
    );
  };
  const wirePoints: THREE.Vector3[] = [];
  const steps = curve ? 44 : 16;
  for (let index = 0; index <= steps; index++) wirePoints.push(sample(index / steps));
  const wire = new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(wirePoints),
    48,
    0.026,
    6,
    false,
  );
  builder.add(wire, mats.graphite, new THREE.Matrix4(), { cast: false, receive: false });
  const bulb = UNIT_SPHERE_LO;
  const socket = new THREE.CylinderGeometry(0.055, 0.068, 0.12, 8);
  const haloPlane = new THREE.PlaneGeometry(1, 1);
  for (let index = 1; index < count; index++) {
    const t = index / count;
    const point = sample(t);
    builder.add(
      socket,
      mats.graphite,
      propMatrix(point.x, point.y - 0.07, point.z),
      { cast: false, receive: false },
    );
    builder.add(
      bulb,
      mats.glowWarm,
      propMatrix(point.x, point.y - 0.21, point.z, 0, 0, 0, 0.125, 0.145, 0.125),
      { cast: false, receive: false },
    );
    builder.add(
      haloPlane,
      mats.halo,
      propMatrix(
        point.x,
        point.y - 0.21,
        point.z + 0.05,
        CAMERA_FACING_RX,
        0,
        0,
        1.05,
        1.05,
        1,
      ),
      { cast: false, receive: false, order: 4 },
    );
  }
}

export function addPole(
  builder: PropBuilder,
  kit: ToyKit,
  origin: THREE.Matrix4,
  height: number,
): THREE.Vector3 {
  const { mats } = kit;
  shadowQuad(builder, origin, 0, 0, 1.4, 1.4);
  const base = new THREE.CylinderGeometry(0.17, 0.25, 0.18, 20);
  part(builder, origin, base, mats.walnut, 0, 0.09, 0);
  const shaft = new THREE.CylinderGeometry(0.055, 0.08, height, 16);
  part(builder, origin, shaft, mats.walnut, 0, 0.18 + height / 2, 0);
  part(
    builder,
    origin,
    UNIT_SPHERE_LO,
    mats.brass,
    0,
    0.18 + height + 0.07,
    0,
    0,
    0,
    0,
    0.1,
  );
  const collar = new THREE.TorusGeometry(0.085, 0.03, 6, 16);
  part(
    builder,
    origin,
    collar,
    mats.brass,
    0,
    0.18 + height - 0.1,
    0,
    -Math.PI / 2,
    0,
    0,
  );
  return new THREE.Vector3(0, 0.18 + height + 0.07, 0);
}

// ---------------------------------------------------------------------------
// Ambient: dust, beams
// ---------------------------------------------------------------------------

export function createDustCloud(
  kit: ToyKit,
  center: [number, number, number],
  halfExtents: [number, number, number],
  count: number,
  color: string,
  size: number,
  seed: number,
): THREE.Points {
  const positions = new Float32Array(count * 3);
  let state = seed >>> 0;
  const next = () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
  for (let index = 0; index < count; index++) {
    positions[index * 3] = (next() * 2 - 1) * halfExtents[0];
    positions[index * 3 + 1] = (next() * 2 - 1) * halfExtents[1];
    positions[index * 3 + 2] = (next() * 2 - 1) * halfExtents[2];
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    map: kit.mats.halo.map,
    color,
    size,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
    toneMapped: false,
  });
  const points = new THREE.Points(geometry, material);
  points.position.set(...center);
  points.frustumCulled = false;
  return points;
}

export function addBeam(
  builder: PropBuilder,
  kit: ToyKit,
  origin: THREE.Matrix4,
  warm: boolean,
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  rz = 0,
) {
  const geometry = new THREE.PlaneGeometry(1, 1);
  builder.add(
    geometry,
    warm ? kit.mats.beamWarm : kit.mats.beamCool,
    origin
      .clone()
      .multiply(propMatrix(x, y, z, CAMERA_FACING_RX, 0, rz, width, height, 1)),
    { cast: false, receive: false, order: 3 },
  );
}

export { propMatrix };
