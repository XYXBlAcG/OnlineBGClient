import * as THREE from "three";
import { PropBuilder, ToyKit, propMatrix } from "./propKit";
import {
  DioramaBuildOptions,
  DioramaHandle,
  addAlarmClock,
  addBeam,
  addBlock,
  addBookStack,
  addChessKing,
  addDoorway,
  addPencil,
  addPlant,
  addPool,
  alignedMatrix,
  createDustCloud,
} from "./toyProps";
import {
  CHECKERS_ITEMS,
  DIORAMA_DEFAULTS,
  dioramaFitPoints,
  placementMatrix,
  rotateXZ,
  type DioramaLayout,
  type DioramaPlacement,
} from "./dioramaLayout";

interface DustEntry {
  points: THREE.Points;
  baseY: number;
  speed: number;
  phase: number;
}

const PENCIL_TIP_Y = 0.07;
const DEFAULT_LAYOUT = DIORAMA_DEFAULTS.checkers;

export function createCheckersDiorama(
  kit: ToyKit,
  layout: DioramaLayout = DEFAULT_LAYOUT,
  options: DioramaBuildOptions = {},
): DioramaHandle {
  const editable = Boolean(options.editable);
  const builder = new PropBuilder(kit.mats.shadow);
  const itemBuilders = new Map<string, PropBuilder>();
  const itemRoots = new Map<string, THREE.Group>();
  const group = new THREE.Group();
  const get = (id: string): DioramaPlacement =>
    layout[id] ?? DEFAULT_LAYOUT[id];
  // In editable mode props are built at the origin and positioned by a
  // per-item group so the editor can move them without rebuilding geometry.
  const at = (id: string) =>
    editable ? new THREE.Matrix4() : placementMatrix(get(id));
  const builderFor = (id: string) => {
    if (!editable) return builder;
    let item = itemBuilders.get(id);
    if (!item) {
      item = new PropBuilder(kit.mats.shadow);
      itemBuilders.set(id, item);
    }
    return item;
  };

  // Poolcore pool corner (back-left)
  const poolOrigin = at("pool");
  const pool = addPool(builderFor("pool"), kit, poolOrigin);

  // Superliminal doorway (back-right), glowing toward the board
  const doorOrigin = at("door");
  const door = addDoorway(builderFor("door"), kit, doorOrigin);

  // Superliminal scale joke: giant glossy chess king and a tiny pawn
  addChessKing(builderFor("king"), kit, at("king"));

  // It Takes Two: red twin-bell alarm clock keeping time on the felt
  const clockOrigins = at("clock");
  const clock = addAlarmClock(builderFor("clock"), kit, clockOrigins);

  // It Takes Two: potted plant beside the pool deck
  addPlant(builderFor("plant"), kit, at("plant"), 1, 10);

  // It Takes Two: stack of hardcover books with an oversized pencil
  addBookStack(
    builderFor("books"),
    kit,
    at("books"),
    [
      {
        w: 2.6,
        h: 0.4,
        d: 1.9,
        cover: kit.mats.teal,
        plate: kit.mats.brass,
        ribbon: true,
      },
      {
        w: 2.25,
        h: 0.32,
        d: 1.65,
        cover: kit.mats.mustard,
        plate: kit.mats.ivory,
        dx: 0.08,
        dz: -0.04,
        ry: 0.26,
        ribbon: true,
      },
      {
        w: 1.85,
        h: 0.26,
        d: 1.35,
        cover: kit.mats.coral,
        plate: kit.mats.brass,
        dx: -0.06,
        dz: 0.05,
        ry: -0.2,
      },
    ],
    3.6,
  );
  const pencilReach = CHECKERS_ITEMS.find((item) => item.id === "pencil")
    ?.reach ?? [-2.3, 0.98, -1.3];
  const pencilDirection = new THREE.Vector3(...pencilReach);
  addPencil(
    builderFor("pencil"),
    kit,
    at("pencil").multiply(
      alignedMatrix(
        new THREE.Vector3(0, PENCIL_TIP_Y, 0),
        pencilDirection,
        pencilDirection.length() / 3.9,
      ),
    ),
  );

  // It Takes Two: flat storybook with toy blocks in the front-left notch
  const frontBookOrigin = at("frontBook");
  const frontBookBuilder = builderFor("frontBook");
  addBookStack(
    frontBookBuilder,
    kit,
    frontBookOrigin,
    [
      {
        w: 2.6,
        h: 0.42,
        d: 1.9,
        cover: kit.mats.coral,
        plate: kit.mats.brass,
        ribbon: true,
      },
    ],
    3.4,
  );
  addBlock(
    frontBookBuilder,
    kit,
    frontBookOrigin.clone().multiply(propMatrix(0.26, 0.42, 0.06, 0, 0.5, 0)),
    0.52,
    kit.mats.teal,
    kit.mats.ivory,
  );
  addBlock(
    builderFor("mustardBlock"),
    kit,
    at("mustardBlock"),
    0.44,
    kit.mats.mustard,
    kit.mats.coral,
  );

  // Front-right notch: blocks and a small beach ball
  const coralBuilder = builderFor("coralBlock");
  const coralOrigin = at("coralBlock");
  addBlock(coralBuilder, kit, coralOrigin, 0.62, kit.mats.coral, kit.mats.ivory);
  coralBuilder.addShadow(0, 0, 1.4, 1.4, 0, coralOrigin);
  const skyBuilder = builderFor("skyBlock");
  const skyOrigin = at("skyBlock");
  addBlock(skyBuilder, kit, skyOrigin, 0.48, kit.mats.sky, kit.mats.ivory);
  skyBuilder.addShadow(0, 0, 1.1, 1.1, 0, skyOrigin);
  const ballBuilder = builderFor("ball");
  const ballOrigin = at("ball");
  ballBuilder.add(
    new THREE.SphereGeometry(1, 24, 16),
    kit.mats.ball,
    ballOrigin.clone().multiply(propMatrix(0, 0.42, 0, 0.3, -0.6, 0.25, 0.42)),
  );
  ballBuilder.addShadow(0, 0, 1.3, 1.3, 0, ballOrigin);

  // Additive light shafts follow the doorway and the pool
  const beam = (
    id: string,
    anchor: DioramaPlacement,
    warm: boolean,
    dx: number,
    baseY: number,
    dz: number,
    width: number,
    height: number,
    rz: number,
  ) => {
    const [ox, oz] = rotateXZ(dx * anchor.scale, dz * anchor.scale, anchor.ry);
    const x = anchor.x + ox;
    const y = baseY * anchor.scale;
    const z = anchor.z + oz;
    if (editable) {
      addBeam(
        builderFor(id),
        kit,
        placementMatrix(anchor).invert(),
        warm,
        x,
        y,
        z,
        width * anchor.scale,
        height * anchor.scale,
        rz,
      );
      return;
    }
    addBeam(
      builder,
      kit,
      new THREE.Matrix4(),
      warm,
      x,
      y,
      z,
      width * anchor.scale,
      height * anchor.scale,
      rz,
    );
  };
  beam("door", get("door"), true, -2.35, 3.0, 3.05, 3.4, 5.6, 0.46);
  beam("door", get("door"), true, -1.05, 3.2, 1.75, 2.4, 5.2, 0.3);
  beam("pool", get("pool"), false, 1.45, 2.8, 1.6, 4.0, 5.0, -0.36);

  const house = builder.finish();
  const dust: DustEntry[] = [];
  const addDust = (
    center: [number, number, number],
    half: [number, number, number],
    count: number,
    color: string,
    size: number,
    seed: number,
    speed: number,
  ) => {
    const points = createDustCloud(kit, center, half, count, color, size, seed);
    group.add(points);
    dust.push({ points, baseY: center[1], speed, phase: seed * 0.01 });
  };
  addDust([5.4, 2.0, -4.8], [3.0, 1.4, 2.4], 44, "#ffdca6", 0.3, 11, 0.00005);
  addDust([-6.4, 1.6, -5.4], [2.4, 1.1, 2.1], 34, "#aef5ef", 0.26, 29, -0.00004);
  addDust([0.6, 2.6, -1.2], [4.6, 1.3, 3.6], 38, "#ffe6bd", 0.22, 47, 0.00003);

  if (!editable) {
    group.add(house, pool.light, door.light, clock.pivot);
  } else {
    if (house.children.length > 0) group.add(house);
    for (const [id, itemBuilder] of itemBuilders) {
      const itemGroup = new THREE.Group();
      itemGroup.matrixAutoUpdate = false;
      itemGroup.matrix.copy(placementMatrix(get(id)));
      itemGroup.matrixWorldNeedsUpdate = true;
      itemGroup.add(itemBuilder.finish());
      group.add(itemGroup);
      itemRoots.set(id, itemGroup);
    }
    itemRoots.get("pool")?.add(pool.light);
    itemRoots.get("door")?.add(door.light);
    itemRoots.get("clock")?.add(clock.pivot);
  }

  const fitPoints = dioramaFitPoints("checkers", layout);
  const moveItem = editable
    ? (id: string, placement: DioramaPlacement) => {
        const root = itemRoots.get(id);
        if (!root) return false;
        root.matrix.copy(placementMatrix(placement));
        root.matrixWorldNeedsUpdate = true;
        return true;
      }
    : undefined;

  return {
    group,
    fitPoints,
    moveItem,
    update(now: number, motion: boolean) {
      const t = motion ? now : 0;
      kit.mats.waterTexture.offset.set((t * 0.000022) % 1, (t * 0.000014) % 1);
      kit.mats.halo.opacity = 0.25 + (motion ? Math.sin(t * 0.0016) * 0.03 : 0);
      kit.mats.water.emissiveIntensity =
        0.07 + (motion ? Math.sin(t * 0.0012) * 0.012 : 0);
      clock.second.rotation.z = -(t * 0.00035);
      clock.minute.rotation.z = 0.18 - t * 0.000025;
      for (const entry of dust) {
        entry.points.rotation.y = t * entry.speed;
        entry.points.position.y =
          entry.baseY + (motion ? Math.sin(t * 0.0004 + entry.phase) * 0.1 : 0);
      }
    },
  };
}
