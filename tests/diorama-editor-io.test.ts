import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  DIORAMA_BASE_FIT,
  DIORAMA_DEFAULTS,
  DIORAMA_ITEMS,
  DIORAMA_LIMITS,
  allItemFitPoints,
  cloneLayout,
  dioramaFitPoints,
  sanitizeLayout,
  sameLayout,
  type DioramaKind,
} from "../src/client/scene3d/dioramaLayout";
import { createCheckersDiorama } from "../src/client/scene3d/checkersDiorama";
import { createFlightDiorama } from "../src/client/scene3d/flightDiorama";
import { fitProtectedFixedCamera } from "../src/client/scene3d/editor/cameraFit";
import {
  convexHull2D,
  exportFileName,
  generateDefaultLayoutCode,
  layoutToJson,
  layoutsBundleToJson,
  parseLayoutImport,
  pointInConvexPolygon,
} from "../src/client/scene3d/editor/layoutIO";
import type { ToyKit } from "../src/client/scene3d/propKit";
import { fitFixedCamera } from "../src/client/scene3d/toyTable";

function fakeKit(): ToyKit {
  const cache = new Map<string, THREE.MeshBasicMaterial>();
  const mats = new Proxy(
    {},
    {
      get(target, prop) {
        if (typeof prop !== "string") return undefined;
        let material = cache.get(prop);
        if (!material) {
          material = new THREE.MeshBasicMaterial();
          cache.set(prop, material);
        }
        (target as Record<string, unknown>)[prop] = material;
        return material;
      },
    },
  );
  return { mats } as unknown as ToyKit;
}

function worldGeometrySnapshot(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const byMaterial = new Map<string, number[]>();
  const lights: number[] = [];
  const point = new THREE.Vector3();
  root.traverse((object) => {
    const light = object as THREE.PointLight;
    if (light.isPointLight) {
      light.getWorldPosition(point);
      lights.push(
        Math.round(point.x * 1000) / 1000,
        Math.round(point.y * 1000) / 1000,
        Math.round(point.z * 1000) / 1000,
      );
      return;
    }
    const mesh = object as THREE.Mesh;
    const geometry = mesh.geometry;
    const position = geometry?.getAttribute("position");
    if (!position) return;
    const material = Array.isArray(mesh.material)
      ? mesh.material[0]
      : mesh.material;
    // Dust clouds allocate fresh PointsMaterials per build; compare by type.
    const key = material ? material.type : "none";
    let bucket = byMaterial.get(key);
    if (!bucket) {
      bucket = [];
      byMaterial.set(key, bucket);
    }
    for (let index = 0; index < position.count; index++) {
      point.fromBufferAttribute(position, index).applyMatrix4(mesh.matrixWorld);
      bucket.push(
        Math.round(point.x * 1000) / 1000,
        Math.round(point.y * 1000) / 1000,
        Math.round(point.z * 1000) / 1000,
      );
    }
  });
  const sorted = new Map<string, number[]>();
  for (const [key, values] of byMaterial) sorted.set(key, values.sort((a, b) => a - b));
  lights.sort((a, b) => a - b);
  return { byMaterial: sorted, lights };
}

function expectSameGeometry(a: THREE.Object3D, b: THREE.Object3D) {
  const left = worldGeometrySnapshot(a);
  const right = worldGeometrySnapshot(b);
  expect([...left.byMaterial.keys()].sort()).toEqual(
    [...right.byMaterial.keys()].sort(),
  );
  for (const [key, values] of left.byMaterial) {
    const other = right.byMaterial.get(key)!;
    expect(other.length).toBe(values.length);
    for (let index = 0; index < values.length; index++) {
      expect(Math.abs(values[index] - other[index])).toBeLessThan(0.01);
    }
  }
  expect(right.lights.length).toBe(left.lights.length);
  for (let index = 0; index < left.lights.length; index++) {
    expect(Math.abs(left.lights[index] - right.lights[index])).toBeLessThan(
      0.01,
    );
  }
}

describe("editor layout import", () => {
  it("accepts a full single-scene layout object", () => {
    const result = parseLayoutImport(
      layoutToJson(DIORAMA_DEFAULTS.checkers),
      "checkers",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.source).toBe("layout");
    expect(result.warnings).toEqual([]);
    expect(sameLayout(result.layout, DIORAMA_DEFAULTS.checkers)).toBe(true);
  });

  it("fills missing items and fields with defaults and warns", () => {
    const result = parseLayoutImport(
      JSON.stringify({ pool: { x: 1, z: 2 } }),
      "checkers",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.layout.pool.x).toBe(1);
    expect(result.layout.pool.z).toBe(2);
    expect(result.layout.pool.ry).toBe(DIORAMA_DEFAULTS.checkers.pool.ry);
    expect(result.layout.pool.scale).toBe(DIORAMA_DEFAULTS.checkers.pool.scale);
    expect(sameLayout(result.layout, DIORAMA_DEFAULTS.checkers)).toBe(false);
    expect(result.layout.door).toEqual(DIORAMA_DEFAULTS.checkers.door);
    expect(
      result.warnings.some((line) => line.includes("泳池") && line.includes("ry")),
    ).toBe(true);
    expect(
      result.warnings.some((line) => line.includes("光门") && line.includes("默认")),
    ).toBe(true);
  });

  it("clamps out-of-range numbers with warnings", () => {
    const result = parseLayoutImport(
      JSON.stringify({
        pool: { x: 99, z: -40, ry: 9, scale: 0.1 },
      }),
      "checkers",
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.layout.pool.x).toBe(DIORAMA_LIMITS.x[1]);
    expect(result.layout.pool.z).toBe(DIORAMA_LIMITS.z[0]);
    expect(result.layout.pool.ry).toBeCloseTo(DIORAMA_LIMITS.ry[1], 6);
    expect(result.layout.pool.scale).toBe(DIORAMA_LIMITS.scale[0]);
    expect(result.warnings.filter((line) => line.includes("超出范围"))).toHaveLength(4);
  });

  it("ignores unknown keys with warnings", () => {
    const layout = cloneLayout(DIORAMA_DEFAULTS.checkers) as Record<
      string,
      unknown
    >;
    layout.bogus = { x: 1 };
    layout.pool = { ...(layout.pool as object), extra: true };
    const result = parseLayoutImport(JSON.stringify(layout), "checkers");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.warnings.some((line) => line.includes("bogus"))).toBe(true);
    expect(result.warnings.some((line) => line.includes("extra"))).toBe(true);
  });

  it("rejects malformed JSON, wrong types and non-finite numbers", () => {
    const malformed = parseLayoutImport("{ pool: ", "checkers");
    expect(malformed.ok).toBe(false);
    if (!malformed.ok) {
      expect(malformed.errors[0]).toContain("JSON 解析失败");
    }
    const arrayTop = parseLayoutImport("[]", "checkers");
    expect(arrayTop.ok).toBe(false);
    if (!arrayTop.ok) expect(arrayTop.errors[0]).toContain("顶层必须是 JSON 对象");
    const empty = parseLayoutImport("{}", "checkers");
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.errors[0]).toContain("未找到跳棋布景");

    const infinity = parseLayoutImport(
      '{"pool":{"x":1e999,"z":0,"ry":0,"scale":1}}',
      "checkers",
    );
    expect(infinity.ok).toBe(false);
    if (!infinity.ok) expect(infinity.errors[0]).toContain("必须是有限数字");

    const wrongObject = parseLayoutImport('{"pool": 5}', "checkers");
    expect(wrongObject.ok).toBe(false);
    if (!wrongObject.ok) expect(wrongObject.errors[0]).toContain("必须是对象");
  });

  it("reads the matching scene from a dual-scene bundle", () => {
    const checkers = cloneLayout(DIORAMA_DEFAULTS.checkers);
    checkers.pool.x = 3.5;
    const flight = cloneLayout(DIORAMA_DEFAULTS.flight);
    flight.globe.z = -4.25;
    const bundle = layoutsBundleToJson({ checkers, flight });
    const fromCheckers = parseLayoutImport(bundle, "checkers");
    expect(fromCheckers.ok).toBe(true);
    if (!fromCheckers.ok) return;
    expect(fromCheckers.source).toBe("bundle");
    expect(fromCheckers.warnings).toEqual([]);
    expect(fromCheckers.layout.pool.x).toBe(3.5);

    const fromFlight = parseLayoutImport(bundle, "flight");
    expect(fromFlight.ok).toBe(true);
    if (!fromFlight.ok) return;
    expect(fromFlight.layout.globe.z).toBe(-4.25);

    const onlyCheckers = parseLayoutImport(
      JSON.stringify({ version: 1, checkers }),
      "flight",
    );
    expect(onlyCheckers.ok).toBe(false);
    if (!onlyCheckers.ok) expect(onlyCheckers.errors[0]).toContain('"flight"');

    const badSub = parseLayoutImport(
      JSON.stringify({ checkers: [] }),
      "checkers",
    );
    expect(badSub.ok).toBe(false);
    if (!badSub.ok) expect(badSub.errors[0]).toContain("必须是布局对象");
  });
});

describe("editor default table code and exports", () => {
  it("generates a paste-ready constant for the current scene", () => {
    const layout = cloneLayout(DIORAMA_DEFAULTS.checkers);
    layout.king.x = 1.23456;
    layout.king.ry = -0.5;
    const code = generateDefaultLayoutCode("checkers", layout);
    const lines = code.split("\n");
    expect(lines[0]).toBe(
      "export const CHECKERS_LAYOUT_DEFAULT: DioramaLayout = {",
    );
    expect(lines[lines.length - 1]).toBe("};");
    expect(code).toContain(
      "  pool: { x: -7.35, z: -6.6, ry: 0.1, scale: 1 },",
    );
    expect(code).toContain("  king: { x: 1.2346, z: -2.5, ry: -0.5, scale: 1 },");
    const order = DIORAMA_ITEMS.checkers.map((meta) => meta.id);
    const codeOrder = lines
      .slice(1, -1)
      .map((line) => line.trim().split(":")[0]);
    expect(codeOrder).toEqual(order);

    const flightCode = generateDefaultLayoutCode(
      "flight",
      DIORAMA_DEFAULTS.flight,
    );
    expect(flightCode.startsWith("export const FLIGHT_LAYOUT_DEFAULT: DioramaLayout = {")).toBe(
      true,
    );
    expect(flightCode).toContain(
      "  globe: { x: -11.7, z: -5.6, ry: 0.5, scale: 1 },",
    );
  });

  it("serializes single and dual exports that round-trip through import", () => {
    const checkers = cloneLayout(DIORAMA_DEFAULTS.checkers);
    checkers.ball.x = 4.2;
    const flight = cloneLayout(DIORAMA_DEFAULTS.flight);
    flight.compass.scale = 1.3;
    const single = layoutToJson(checkers);
    const parsedSingle = parseLayoutImport(single, "checkers");
    expect(parsedSingle.ok).toBe(true);
    if (parsedSingle.ok) expect(parsedSingle.layout.ball.x).toBe(4.2);
    const bundle = layoutsBundleToJson({ checkers, flight });
    const parsedBundle = parseLayoutImport(bundle, "flight");
    expect(parsedBundle.ok).toBe(true);
    if (parsedBundle.ok) expect(parsedBundle.layout.compass.scale).toBe(1.3);
    expect(exportFileName("checkers")).toBe("diorama-checkers.json");
    expect(exportFileName("flight")).toBe("diorama-flight.json");
    expect(exportFileName("all")).toContain("checkers");
    expect(exportFileName("all")).toContain("flight");
  });
});

describe("layout sanitize and fit points", () => {
  it("sanitizes missing, extra, non-finite and out-of-range values", () => {
    const raw: Record<string, unknown> = {
      pool: {
        x: Number.NaN,
        z: Number.POSITIVE_INFINITY,
        ry: -9,
        scale: 9,
        extra: "keep-out",
      },
      door: [1, 2, 3],
      unknown: { x: 1 },
    };
    const before = JSON.stringify(raw);
    const clean = sanitizeLayout("checkers", raw);
    expect(JSON.stringify(raw)).toBe(before);
    expect(Object.keys(clean).sort()).toEqual(
      DIORAMA_ITEMS.checkers.map((meta) => meta.id).sort(),
    );
    expect(clean.pool.x).toBe(DIORAMA_DEFAULTS.checkers.pool.x);
    expect(clean.pool.z).toBe(DIORAMA_DEFAULTS.checkers.pool.z);
    expect(clean.pool.ry).toBeCloseTo(-Math.PI, 6);
    expect(clean.pool.scale).toBe(DIORAMA_LIMITS.scale[1]);
    expect(clean.door).toEqual(DIORAMA_DEFAULTS.checkers.door);
    expect(clean.king).toEqual(DIORAMA_DEFAULTS.checkers.king);
    const fromArray = sanitizeLayout("flight", [1, 2]);
    expect(sameLayout(fromArray, DIORAMA_DEFAULTS.flight)).toBe(true);
  });

  it("keeps the hand-tuned base framing for default layouts", () => {
    const points = dioramaFitPoints("checkers", DIORAMA_DEFAULTS.checkers);
    expect(points).toHaveLength(DIORAMA_BASE_FIT.checkers.length);
    expect(points[0].x).toBe(DIORAMA_BASE_FIT.checkers[0][0]);
    expect(points[0].y).toBe(DIORAMA_BASE_FIT.checkers[0][1]);
    const flightPoints = dioramaFitPoints("flight", DIORAMA_DEFAULTS.flight);
    expect(flightPoints).toHaveLength(DIORAMA_BASE_FIT.flight.length);
  });

  it("adds rotated footprint and top corners for edited items", () => {
    const layout = cloneLayout(DIORAMA_DEFAULTS.checkers);
    layout.pool = { x: 0, z: 0, ry: Math.PI / 4, scale: 1 };
    layout.door.ry = Math.PI / 4;
    const points = dioramaFitPoints("checkers", layout);
    const extras = points.slice(DIORAMA_BASE_FIT.checkers.length);
    expect(extras.length).toBeGreaterThan(0);
    const poolPad = DIORAMA_ITEMS.checkers.find((item) => item.id === "pool")!.pad!;
    const expected = poolPad * Math.SQRT2;
    const maxPoolX = Math.max(
      ...extras.filter((point) => Math.abs(point.z) < 0.001 && point.y === 0.3).map((point) => Math.abs(point.x)),
    );
    expect(maxPoolX).toBeCloseTo(expected, 4);
    for (const point of points) {
      expect(Number.isFinite(point.x)).toBe(true);
      expect(Number.isFinite(point.y)).toBe(true);
      expect(Number.isFinite(point.z)).toBe(true);
    }
  });

  it("keeps extreme sanitized layouts finite", () => {
    for (const kind of ["checkers", "flight"] as DioramaKind[]) {
      const raw: Record<string, unknown> = {};
      for (const meta of DIORAMA_ITEMS[kind]) {
        raw[meta.id] = { x: 500, z: -500, ry: 99, scale: 99 };
      }
      const layout = sanitizeLayout(kind, raw);
      const all = allItemFitPoints(kind, layout);
      expect(all.length).toBeGreaterThan(DIORAMA_ITEMS[kind].length * 4);
      for (const point of all) {
        expect(Number.isFinite(point.x)).toBe(true);
        expect(Number.isFinite(point.y)).toBe(true);
        expect(Number.isFinite(point.z)).toBe(true);
      }
    }
  });
});

describe("convex hull picking helpers", () => {
  it("builds a hull and tests containment", () => {
    const hull = convexHull2D([
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
      [5, 5],
    ]);
    expect(hull).toHaveLength(4);
    expect(pointInConvexPolygon(5, 5, hull)).toBe(true);
    expect(pointInConvexPolygon(-1, 5, hull)).toBe(false);
    expect(pointInConvexPolygon(5, 11, hull)).toBe(false);
  });
});

describe("protected camera fitting", () => {
  const dir = new THREE.Vector3(0, 1.16, 0.98).normalize();
  const target = new THREE.Vector3(0, 0.05, 0.15);
  const margins = { left: 0.95, right: 0.95, top: 0.92, bottom: 0.94 };

  it("matches fitFixedCamera for ordinary layouts", () => {
    const points: THREE.Vector3[] = [];
    for (const [x, z] of [
      [-9.2, -9.2],
      [9.2, -9.2],
      [-9.2, 9.2],
      [9.2, 9.2],
    ]) {
      points.push(new THREE.Vector3(x, -0.62, z), new THREE.Vector3(x, 1.2, z));
    }
    const plain = new THREE.PerspectiveCamera(34, 1.4, 0.1, 120);
    fitFixedCamera(plain, target, dir, points, margins);
    const guarded = new THREE.PerspectiveCamera(34, 1.4, 0.1, 120);
    fitProtectedFixedCamera(guarded, target, dir, points, margins, 120);
    expect(guarded.position.distanceTo(plain.position)).toBeLessThan(1e-6);
    expect(guarded.quaternion.angleTo(plain.quaternion)).toBeLessThan(1e-6);
    expect(guarded.far).toBeGreaterThanOrEqual(120);
  });

  it("keeps default checkers and flight framing positions unchanged", () => {
    const cases: {
      kind: DioramaKind;
      target: THREE.Vector3;
      direction: THREE.Vector3;
      margins: { left: number; right: number; top: number; bottom: number };
      baseFar: number;
      points: THREE.Vector3[];
    }[] = [
      {
        kind: "checkers",
        target: new THREE.Vector3(0, 0.05, 0.15),
        direction: new THREE.Vector3(0, 1.16, 0.98).normalize(),
        margins: { left: 0.95, right: 0.95, top: 0.92, bottom: 0.94 },
        baseFar: 120,
        points: [],
      },
      {
        kind: "flight",
        target: new THREE.Vector3(0, 0.02, 0.08),
        direction: new THREE.Vector3(0, 1.16, 1.04).normalize(),
        margins: { left: 0.95, right: 0.95, top: 0.93, bottom: 0.94 },
        baseFar: 140,
        points: [],
      },
    ];
    for (const entry of cases) {
      if (entry.kind === "checkers") {
        for (let index = 0; index < 12; index++) {
          const angle = -Math.PI / 2 + (index * Math.PI) / 6;
          const radius = index % 2 === 0 ? 7.62 : 3.86;
          const x = Math.cos(angle) * radius;
          const z = Math.sin(angle) * radius;
          entry.points.push(
            new THREE.Vector3(x, -0.62, z),
            new THREE.Vector3(x, 0.7, z),
          );
        }
        for (const [x, y, z] of DIORAMA_BASE_FIT.checkers) {
          entry.points.push(new THREE.Vector3(x, y - 0.62, z));
        }
      } else {
        for (const x of [-9.16, 9.16]) {
          for (const z of [-9.16, 9.16]) {
            for (const y of [-0.62, 0.72]) {
              entry.points.push(new THREE.Vector3(x, y, z));
            }
          }
        }
        for (const [x, y, z] of DIORAMA_BASE_FIT.flight) {
          entry.points.push(new THREE.Vector3(x, y - 0.62, z));
        }
      }
      const plain = new THREE.PerspectiveCamera(34, 1.23, 0.1, entry.baseFar);
      fitFixedCamera(
        plain,
        entry.target,
        entry.direction,
        entry.points,
        entry.margins,
      );
      const guarded = new THREE.PerspectiveCamera(34, 1.23, 0.1, entry.baseFar);
      fitProtectedFixedCamera(
        guarded,
        entry.target,
        entry.direction,
        entry.points,
        entry.margins,
        entry.baseFar,
      );
      expect(guarded.position.distanceTo(plain.position)).toBeLessThan(1e-6);
      expect(guarded.quaternion.angleTo(plain.quaternion)).toBeLessThan(1e-6);
      expect(guarded.far).toBeGreaterThanOrEqual(entry.baseFar);
    }
  });

  it("extends far and backs off for extreme layouts instead of clipping", () => {
    const points: THREE.Vector3[] = [];
    for (const x of [-26, 26]) {
      for (const z of [-26, 26]) {
        points.push(new THREE.Vector3(x, -2, z), new THREE.Vector3(x, 8, z));
      }
    }
    const camera = new THREE.PerspectiveCamera(34, 0.3, 0.1, 20);
    const far = fitProtectedFixedCamera(
      camera,
      target,
      dir,
      points,
      margins,
      20,
    );
    expect(far).toBeGreaterThan(20);
    expect(Number.isFinite(camera.position.x)).toBe(true);
    expect(Number.isFinite(far)).toBe(true);
    const projected = new THREE.Vector3();
    let maxDistance = 0;
    for (const point of points) {
      maxDistance = Math.max(maxDistance, camera.position.distanceTo(point));
      projected.copy(point).project(camera);
      expect(projected.z).toBeGreaterThanOrEqual(-1);
      expect(projected.z).toBeLessThanOrEqual(1);
      expect(projected.x).toBeGreaterThanOrEqual(-margins.left - 1e-3);
      expect(projected.x).toBeLessThanOrEqual(margins.right + 1e-3);
      expect(projected.y).toBeLessThanOrEqual(margins.top + 1e-3);
      expect(projected.y).toBeGreaterThanOrEqual(-margins.bottom - 1e-3);
    }
    expect(camera.far).toBeGreaterThanOrEqual(maxDistance);
  });
});

describe("editable diorama mode", () => {
  it("renders the default checkers scene identically to the merged build", () => {
    const kit = fakeKit();
    const merged = createCheckersDiorama(kit);
    const editable = createCheckersDiorama(kit, DIORAMA_DEFAULTS.checkers, {
      editable: true,
    });
    expectSameGeometry(merged.group, editable.group);
    expect(editable.moveItem).toBeTypeOf("function");
  }, 30000);

  it("renders the default flight scene identically to the merged build", () => {
    const kit = fakeKit();
    const merged = createFlightDiorama(kit);
    const editable = createFlightDiorama(kit, DIORAMA_DEFAULTS.flight, {
      editable: true,
    });
    expectSameGeometry(merged.group, editable.group);
  }, 30000);

  it("moves a single item incrementally to match a rebuilt layout", () => {
    const kit = fakeKit();
    const moved = cloneLayout(DIORAMA_DEFAULTS.checkers);
    moved.king = { x: 0.5, z: 2.25, ry: -0.4, scale: 1.15 };
    const rebuilt = createCheckersDiorama(kit, moved);
    const editable = createCheckersDiorama(kit, DIORAMA_DEFAULTS.checkers, {
      editable: true,
    });
    expect(editable.moveItem!("king", moved.king)).toBe(true);
    expect(editable.moveItem!("missing", moved.king)).toBe(false);
    expectSameGeometry(rebuilt.group, editable.group);

    const flightKit = fakeKit();
    const flightMoved = cloneLayout(DIORAMA_DEFAULTS.flight);
    flightMoved.door = {
      x: flightMoved.door.x + 1.5,
      z: flightMoved.door.z - 0.75,
      ry: flightMoved.door.ry,
      scale: flightMoved.door.scale,
    };
    flightMoved.clock.scale = 1.2;
    const flightRebuilt = createFlightDiorama(flightKit, flightMoved);
    const flightEditable = createFlightDiorama(
      flightKit,
      DIORAMA_DEFAULTS.flight,
      { editable: true },
    );
    expect(flightEditable.moveItem!("door", flightMoved.door)).toBe(true);
    expect(flightEditable.moveItem!("clock", flightMoved.clock)).toBe(true);
    expectSameGeometry(flightRebuilt.group, flightEditable.group);
  }, 30000);
});
