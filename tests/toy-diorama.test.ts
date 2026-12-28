import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { PropBuilder, propMatrix } from "../src/client/scene3d/propKit";
import {
  alignedMatrix,
  roundedBlock,
} from "../src/client/scene3d/toyProps";

describe("diorama prop builder", () => {
  it("merges parts that share a material into one draw call", () => {
    const shadow = new THREE.MeshBasicMaterial();
    const body = new THREE.MeshStandardMaterial();
    const accent = new THREE.MeshBasicMaterial();
    const builder = new PropBuilder(shadow);
    for (let index = 0; index < 12; index++) {
      builder.add(new THREE.BoxGeometry(1, 1, 1), body, propMatrix(index, 0, 0));
    }
    builder.add(new THREE.SphereGeometry(1, 8, 6), accent, propMatrix(0, 1, 0));
    builder.addShadow(0, 0, 4, 4);
    const group = builder.finish();
    expect(group.children).toHaveLength(3);
    const shadowMesh = group.children.find(
      (child) => (child as THREE.Mesh).material === shadow,
    ) as THREE.Mesh;
    expect(shadowMesh.renderOrder).toBe(1);
    expect(shadowMesh.castShadow).toBe(false);
    const bodyMesh = group.children.find(
      (child) => (child as THREE.Mesh).material === body,
    ) as THREE.Mesh;
    expect(bodyMesh.castShadow).toBe(true);
    expect(bodyMesh.geometry.getAttribute("position").count).toBe(12 * 36);
  });

  it("builds rounded blocks with the requested outer size", () => {
    const geometry = roundedBlock(2, 0.5, 1.2, 0.2, 0.05);
    geometry.computeBoundingBox();
    const box = geometry.boundingBox!;
    expect(box.max.x - box.min.x).toBeCloseTo(2, 1);
    expect(box.max.y - box.min.y).toBeCloseTo(0.5, 1);
    expect(box.max.z - box.min.z).toBeCloseTo(1.2, 1);
    expect(box.min.y).toBeCloseTo(0, 3);
  });

  it("aligns oversized props along an arbitrary axis", () => {
    const matrix = alignedMatrix(
      new THREE.Vector3(1, 2, 3),
      new THREE.Vector3(0, 0, 2),
      0.5,
    );
    const tip = new THREE.Vector3(0, 4, 0).applyMatrix4(matrix);
    expect(tip.x).toBeCloseTo(1, 5);
    expect(tip.y).toBeCloseTo(2, 5);
    expect(tip.z).toBeCloseTo(5, 5);
  });
});
