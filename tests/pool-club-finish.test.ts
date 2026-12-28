// @vitest-environment jsdom
import * as THREE from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  ballContacts,
  clothPocketMask,
  clubPockets,
  clubTrim,
  litCloth,
} from "../src/client/pool/render3d/club-finish";
import { poolLayout } from "../src/domain/pool/table";

beforeEach(() => {
  const context = {
    fillRect() {},
    beginPath() {},
    lineTo() {},
    stroke() {},
    createRadialGradient() {
      return { addColorStop() {} };
    },
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => context as never,
  );
});
afterEach(() => {
  vi.restoreAllMocks();
});

it.each(["eight-ball", "party"] as const)(
  "keeps the %s leather and trim behind every jaw",
  (mode) => {
    const layout = poolLayout(mode);
    const { width, height, pocketRadius } = layout.table;
    const trim = clubTrim(layout, false);
    trim.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    function hits(x: number, z: number) {
      ray.set(new THREE.Vector3(x, 1, z), new THREE.Vector3(0, -1, 0));
      return ray.intersectObject(trim, true);
    }
    for (const { x, y } of layout.pockets) {
      for (let i = 0; i < 32; i++) {
        const angle = (Math.PI * i) / 16;
        expect(
          hits(
            x + 0.97 * pocketRadius * Math.cos(angle),
            y + 0.97 * pocketRadius * Math.sin(angle),
          ),
        ).toHaveLength(0);
      }
      const probeX = x === 0 ? x : x + Math.sign(x) * 0.068;
      const probeY =
        x === 0
          ? y + Math.sign(y) * pocketRadius * 1.7
          : y + Math.sign(y) * 0.068;
      expect(hits(probeX, probeY)).not.toHaveLength(0);
    }
    for (const obj of trim.children) {
      const pos = (obj as THREE.Mesh).geometry.getAttribute("position");
      for (let i = 0; i < pos.count; i++) {
        if (
          Math.abs(pos.getX(i)) < width / 2 &&
          Math.abs(pos.getZ(i)) < height / 2
        )
          throw new Error("Trim crossed the playable cloth");
      }
    }
    expect(trim.children).toHaveLength(3);
    expect(clubTrim(layout, true).children).toHaveLength(2);
  },
);

it.each(["eight-ball", "party"] as const)(
  "cuts open cloth pockets and builds collars, wells, and contact shadows for %s",
  (mode) => {
    const layout = poolLayout(mode);
    const { width, height, pocketRadius } = layout.table;
    const mask = clothPocketMask(layout);
    const pixels = mask.image as unknown as {
      data: Uint8Array;
      width: number;
      height: number;
    };
    const greenAt = (x: number, z: number) => {
      const col = Math.max(
        0,
        Math.min(pixels.width - 1, Math.round(((x + width / 2) / width) * pixels.width)),
      );
      const row = Math.max(
        0,
        Math.min(
          pixels.height - 1,
          Math.round(((z + height / 2) / height) * pixels.height),
        ),
      );
      return pixels.data[(row * pixels.width + col) * 4 + 1];
    };
    for (const pocket of layout.pockets) {
      expect(greenAt(pocket.x, pocket.y)).toBeLessThan(20);
    }
    expect(greenAt(0, 0)).toBeGreaterThan(240);
    expect(greenAt(width / 4, height / 4)).toBeGreaterThan(240);

    const assembly = clubPockets(layout, false);
    expect(assembly.children).toHaveLength(3);
    expect(assembly.getObjectByName("Pocket collars")).toBeDefined();
    expect(assembly.getObjectByName("Pocket wells")).toBeDefined();
    expect(assembly.getObjectByName("Pocket contact shadows")).toBeDefined();
    const ray = new THREE.Raycaster();
    const pocket = layout.pockets[1];
    ray.set(
      new THREE.Vector3(pocket.x, 1, pocket.y),
      new THREE.Vector3(0, -1, 0),
    );
    const wellHit = ray.intersectObject(
      assembly.getObjectByName("Pocket wells")!,
      true,
    )[0];
    expect(wellHit?.point.y).toBeLessThan(-0.05);
    ray.set(
      new THREE.Vector3(pocket.x + pocketRadius * 1.2, 1, pocket.y),
      new THREE.Vector3(0, -1, 0),
    );
    const collarHit = ray.intersectObject(
      assembly.getObjectByName("Pocket collars")!,
      true,
    )[0];
    expect(collarHit).toBeDefined();
    expect(collarHit!.point.y).toBeGreaterThan(0.005);
  },
);

it("moves a single batch of contacts with the balls and hides them during jumps and drops", () => {
  const a = new THREE.Mesh(),
    b = new THREE.Mesh();
  const r = 0.031;
  a.position.set(0.2, r, 0.4);
  b.position.set(-0.2, r, -0.4);
  const { mesh, update } = ballContacts(
    new Map([
      [0, a],
      [1, b],
    ]),
    r,
  );
  expect(mesh.count).toBe(2);
  a.position.y = 2 * r;
  b.position.x = 0.5;
  update();
  expect(mesh.count).toBe(1);
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(0, matrix);
  expect(matrix.elements[12]).toBeCloseTo(0.5);
  b.scale.setScalar(0.5);
  update();
  expect(mesh.count).toBe(0);
  a.position.y = r;
  b.visible = false;
  update();
  expect(mesh.count).toBe(1);
  b.visible = true;
  b.scale.setScalar(1);
  b.position.y = r - 0.006;
  a.visible = false;
  update();
  expect(mesh.count).toBe(0);
});

it.each(["eight-ball", "party"] as const)(
  "keeps %s cloth level at the physics boundary with a softer rail falloff",
  (mode) => {
    const { width, height } = poolLayout(mode).table;
    const bed = litCloth(width, height);
    bed.computeBoundingBox();
    const bounds = bed.boundingBox!;
    expect(bounds.max.x).toBeCloseTo(width / 2);
    expect(bounds.min.z).toBeCloseTo(-height / 2);
    expect(bounds.max.y).toBeCloseTo(0);
    expect(bounds.min.y).toBeCloseTo(0);
    const color = bed.getAttribute("color");
    const center = Math.floor(color.count / 2);
    expect(color.getY(center)).toBeGreaterThan(color.getY(0));
    expect(color.getY(0)).toBeGreaterThan(0);
    bed.dispose();
  },
);
