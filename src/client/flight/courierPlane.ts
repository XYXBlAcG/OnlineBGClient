import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { PropBuilder, propMatrix } from "../scene3d/propKit";

export const courierArt =
  typeof location === "undefined" ||
  new URLSearchParams(location.search).get("artFlight") !== "classic";

// Same outline on the seat swatch, home field and wings. First point faces up.
export function squadronMark(color: number): THREE.Vector2[] {
  const points = [24, 3, 10, 4][color];
  return Array.from({ length: points }, (_, i) => {
    const angle = (2 * Math.PI * i) / points;
    const radius = color === 2 && i % 2 ? 0.47 : 1;
    return new THREE.Vector2(
      Math.sin(angle) * radius,
      Math.cos(angle) * radius,
    );
  });
}

export function squadronBadge(color: number) {
  return new THREE.ShapeGeometry(new THREE.Shape(squadronMark(color)));
}

// Model coordinates match the original glTF: +Z nose, 1.45 span, wheels at 0.071.
// Merge static parts by finish. Each numbered livery builds once per scene.
export function buildCourier(color: number, coat: string, serial = 1) {
  const paint = new THREE.MeshPhysicalMaterial({
    color: coat,
    roughness: 0.31,
    clearcoat: 0.52,
    clearcoatRoughness: 0.28,
  });
  const enamel = new THREE.MeshStandardMaterial({
    color: 0xfff3cf,
    roughness: 0.42,
  });
  const bronze = new THREE.MeshStandardMaterial({
    color: 0xfbb34d,
    roughness: 0.32,
    metalness: 0.45,
  });
  const midnight = new THREE.MeshStandardMaterial({
    color: 0x102039,
    roughness: 0.23,
    metalness: 0.21,
  });
  const hull = new PropBuilder(midnight);
  const rotor = new PropBuilder(midnight);
  const half = Math.PI / 2;
  const at = propMatrix;
  const body = (m: THREE.Material, profile: [number, number][]) => {
    hull.add(
      new THREE.LatheGeometry(
        profile.map(([z, r]) => new THREE.Vector2(r, z)),
        16,
      ),
      m,
      at(0, 0.382, 0, half),
    );
  };
  body(paint, [
    [-0.62, 0],
    [-0.595, 0.066],
    [-0.4, 0.096],
    [-0.12, 0.174],
    [0.08, 0.205],
    [0.21, 0.207],
  ]);
  body(enamel, [
    [0.21, 0.207],
    [0.285, 0.197],
  ]);
  body(bronze, [
    [0.285, 0.197],
    [0.335, 0.189],
    [0.36, 0.169],
    [0.36, 0.141],
  ]);
  body(midnight, [
    [0.36, 0.141],
    [0.36, 0],
  ]);
  body(paint, [
    [0.38, 0.068],
    [0.407, 0.09],
    [0.456, 0.074],
    [0.49, 0],
  ]);
  const sphere = new THREE.SphereGeometry(1, 12, 8);
  hull.add(sphere, enamel, at(0, 0.534, -0.02, 0, 0, 0, 0.152, 0.096, 0.211));
  hull.add(sphere, midnight, at(0, 0.56, -0.021, 0, 0, 0, 0.139, 0.147, 0.19));
  const box = (w: number, h: number, d: number, r: number) =>
    new RoundedBoxGeometry(w, h, d, 1, r);
  hull.add(box(1.45, 0.095, 0.345, 0.046), paint, at(0, 0.355, 0.057));
  hull.add(box(0.633, 0.065, 0.192, 0.032), paint, at(0, 0.402, -0.473));
  hull.add(box(0.082, 0.258, 0.18, 0.04), paint, at(0, 0.486, -0.51, -0.36));
  const badge = squadronBadge(color);
  const rod = new THREE.CylinderGeometry(1, 1, 1, 12);
  for (const side of [-1, 1]) {
    if (side === 1) {
      hull.add(badge, enamel, at(0.36, 0.405, 0.057, -half, 0, 0, 0.128));
    } else {
      // Raised enamel serial on the wing, merged into the existing trim.
      const strokes = ["bc", "abdeg", "abcdg", "bcfg"][serial - 1];
      const bars = [
        [0, 1, 3, 0.6], [1.2, 0.5, 0.6, 1], [1.2, -0.5, 0.6, 1],
        [0, -1, 3, 0.6], [-1.2, -0.5, 0.6, 1], [-1.2, 0.5, 0.6, 1], [0, 0, 3, 0.55],
      ];
      for (const stroke of strokes) {
        const [x, z, w, d] = bars[stroke.charCodeAt(0) - 97];
        hull.add(new THREE.BoxGeometry(w * 0.067, 0.009, d * 0.105), enamel,
          at(-0.36 + (serial === 1 ? 0 : x * 0.067), 0.406, 0.057 + z * 0.105));
      }
    }
    for (const x of [0.553, 0.63]) {
      hull.add(
        new THREE.BoxGeometry(0.04, 0.003, 0.27),
        enamel,
        at(side * x, 0.404, 0.057),
      );
    }
    hull.add(
      rod,
      bronze,
      at(0.125 * side, 0.232, 0.107, 0, 0, 0.395 * side, 0.02, 0.227, 0.02),
    );
    hull.add(
      rod,
      midnight,
      at(0.169 * side, 0.15, 0.107, 0, 0, half, 0.079, 0.059, 0.079),
    );
    hull.add(
      rod,
      bronze,
      at(0.2 * side, 0.15, 0.107, 0, 0, half, 0.044, 0.008, 0.044),
    );
    rotor.add(
      sphere,
      midnight,
      at(0, 0.142 * side, 0, 0, 0, 0, 0.043, 0.14, 0.018),
    );
    rotor.add(rod, bronze, at(0, 0.25 * side, 0, 0, 0, 0, 0.027, 0.046, 0.016));
  }
  const model = hull.finish();
  const prop = rotor.finish();
  prop.name = "Propeller";
  prop.position.set(0, 0.382, 0.382);
  prop.rotation.z = 0.68;
  model.add(prop);
  return model;
}
