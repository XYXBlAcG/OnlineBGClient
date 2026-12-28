import * as THREE from "three";
import { PropBuilder, ToyKit, propMatrix } from "./propKit";
import {
  DioramaBuildOptions,
  DioramaHandle,
  addAlarmClock,
  addApplePlinth,
  addBeam,
  addBookStack,
  addCompass,
  addDoorway,
  addGlobe,
  addPencil,
  addPole,
  addStringLights,
  addSuitcase,
  alignedMatrix,
  createDustCloud,
} from "./toyProps";
import {
  DIORAMA_DEFAULTS,
  FLIGHT_ITEMS,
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

const PENCIL_TIP_Y = 0.8;
const LEFT_POLE_HEIGHT = 2.45;
const RIGHT_POLE_HEIGHT = 2.55;
const LEFT_POST_HEIGHT = 2.3;
const RIGHT_POST_HEIGHT = 2.4;
const DEFAULT_LAYOUT = DIORAMA_DEFAULTS.flight;

export function createFlightDiorama(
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
  // Editable mode builds each prop at the origin inside its own group so the
  // editor can move it incrementally (see moveItem below).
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

  // Left flank: traveller's stack — globe, suitcase, swim ring, compass, clock
  const globe = addGlobe(builderFor("globe"), kit, at("globe"), 1.1);
  if (!editable) group.add(globe.pivot);

  addSuitcase(builderFor("suitcase"), kit, at("suitcase"));

  // Swim ring leaning beside the suitcase (the holiday tucked inside the trip)
  const leanQuat = new THREE.Quaternion()
    .setFromAxisAngle(new THREE.Vector3(0, 0, 1), -0.32)
    .multiply(
      new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        Math.PI / 2,
      ),
    );
  const ringOrigin = at("ring");
  const ringBuilder = builderFor("ring");
  ringBuilder.add(
    new THREE.TorusGeometry(0.78, 0.3, 16, 40),
    kit.mats.ringStripe,
    ringOrigin
      .clone()
      .multiply(
        new THREE.Matrix4().compose(
          new THREE.Vector3(0, 1.02, 0),
          leanQuat,
          new THREE.Vector3(1, 1, 1),
        ),
      ),
  );
  ringBuilder.addShadow(0, 0, 2.1, 2.3, 0, ringOrigin);

  addCompass(builderFor("compass"), kit, at("compass"));
  const clock = addAlarmClock(builderFor("clock"), kit, at("clock"));

  const leftPoleOrigin = at("leftPole");
  const leftPoleTop = addPole(
    builderFor("leftPole"),
    kit,
    leftPoleOrigin,
    LEFT_POLE_HEIGHT,
  ).applyMatrix4(placementMatrix(get("leftPole")));

  // Right flank: glowing departure doorway, gallery apple, travel books
  const doorOrigin = at("door");
  const door = addDoorway(builderFor("door"), kit, doorOrigin);
  addApplePlinth(builderFor("apple"), kit, at("apple"));

  addBookStack(
    builderFor("books"),
    kit,
    at("books"),
    [
      {
        w: 2.4,
        h: 0.36,
        d: 1.7,
        cover: kit.mats.navy,
        plate: kit.mats.brass,
        ribbon: true,
      },
      {
        w: 1.95,
        h: 0.3,
        d: 1.4,
        cover: kit.mats.coral,
        plate: kit.mats.brass,
        dx: -0.06,
        dz: 0.04,
        ry: 0.24,
        ribbon: true,
      },
    ],
    3.3,
  );
  const pencilReach = FLIGHT_ITEMS.find((item) => item.id === "pencil")
    ?.reach ?? [2.55, 0, 1.3];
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

  const rightPoleOrigin = at("rightPole");
  const rightPoleTop = addPole(
    builderFor("rightPole"),
    kit,
    rightPoleOrigin,
    RIGHT_POLE_HEIGHT,
  ).applyMatrix4(placementMatrix(get("rightPole")));

  // Rear posts carry the far end of each garland behind the props
  const leftPostOrigin = at("leftPost");
  const leftPostTop = addPole(
    builderFor("leftPost"),
    kit,
    leftPostOrigin,
    LEFT_POST_HEIGHT,
  ).applyMatrix4(placementMatrix(get("leftPost")));
  const rightPostOrigin = at("rightPost");
  const rightPostTop = addPole(
    builderFor("rightPost"),
    kit,
    rightPostOrigin,
    RIGHT_POST_HEIGHT,
  ).applyMatrix4(placementMatrix(get("rightPost")));

  const ballBuilder = builderFor("ball");
  const ballOrigin = at("ball");
  ballBuilder.add(
    new THREE.SphereGeometry(1, 24, 16),
    kit.mats.ball,
    ballOrigin.clone().multiply(propMatrix(0, 0.4, 0, 0.3, 0.8, 0.25, 0.4)),
  );
  ballBuilder.addShadow(0, 0, 1.25, 1.25, 0, ballOrigin);

  // Festoon lights bow outward around the props, clear of globe and door
  const globePlacement = get("globe");
  const doorPlacement = get("door");
  const garlandVia = (
    startPoint: THREE.Vector3,
    endPoint: THREE.Vector3,
    side: -1 | 1,
    reach: [number, number, number],
    drop: [number, number, number],
  ): [number, number, number][] =>
    [0.3, 0.6, 0.85].map((ratio, index) => {
      const point = startPoint.clone().lerp(endPoint, ratio);
      return [
        point.x + side * reach[index],
        point.y - drop[index],
        point.z,
      ];
    });
  const leftPostPlacement = get("leftPost");
  const rightPostPlacement = get("rightPost");
  addStringLights(
    builder,
    kit,
    leftPoleTop.toArray() as [number, number, number],
    leftPostTop.toArray() as [number, number, number],
    10,
    0,
    garlandVia(
      leftPoleTop,
      leftPostTop,
      -1,
      [0.85, 1.15, 0.95].map((v) => v * leftPostPlacement.scale) as [number, number, number],
      [0.3, 0.4, 0.28],
    ),
  );
  addStringLights(
    builder,
    kit,
    rightPoleTop.toArray() as [number, number, number],
    rightPostTop.toArray() as [number, number, number],
    11,
    0,
    garlandVia(
      rightPoleTop,
      rightPostTop,
      1,
      [0.55, 0.85, 0.7].map((v) => v * rightPostPlacement.scale) as [number, number, number],
      [0.3, 0.42, 0.3],
    ),
  );

  // Light shafts follow the doorway and the globe
  const beam = (
    id: string,
    anchor: { x: number; z: number; ry: number; scale: number },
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
  beam("door", doorPlacement, true, -2.15, 3.2, 3.0, 3.4, 5.6, 0.44);
  beam("door", doorPlacement, true, -1.65, 3.0, 7.2, 2.6, 4.8, 0.3);
  beam("globe", globePlacement, false, 1.6, 2.9, 2.9, 3.6, 5.0, -0.4);

  const house = builder.finish();
  if (!editable) {
    group.add(house, door.light, clock.pivot);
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
    itemRoots.get("globe")?.add(globe.pivot);
    itemRoots.get("door")?.add(door.light);
    itemRoots.get("clock")?.add(clock.pivot);
  }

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
  addDust([8.8, 2.2, -1.0], [3.4, 1.6, 3.6], 48, "#ffdca6", 0.3, 13, 0.00005);
  addDust([-8.6, 2.0, -1.2], [3.2, 1.5, 3.6], 42, "#bfe8ff", 0.27, 31, -0.00004);
  addDust([0, 3.2, -4.0], [6.4, 1.3, 3.4], 46, "#fff0cf", 0.22, 53, 0.00003);

  const fitPoints = dioramaFitPoints("flight", layout);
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
      kit.mats.halo.opacity = 0.25 + (motion ? Math.sin(t * 0.0016) * 0.03 : 0);
      globe.pivot.quaternion
        .copy(globe.baseQuat)
        .multiply(
          new THREE.Quaternion().setFromAxisAngle(
            new THREE.Vector3(0, 1, 0),
            t * 0.00012 + 0.6,
          ),
        );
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
