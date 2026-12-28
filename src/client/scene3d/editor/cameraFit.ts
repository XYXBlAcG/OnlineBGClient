import * as THREE from "three";
import { fitFixedCamera, type FrameMargins } from "../toyTable";

const FAR_MARGIN = 24;
const MAX_EXPAND_STEPS = 32;

function allPointsFit(
  camera: THREE.PerspectiveCamera,
  points: THREE.Vector3[],
  margins: FrameMargins,
  scratch: THREE.Vector3,
) {
  for (const point of points) {
    scratch.copy(point).project(camera);
    if (scratch.z < -1 || scratch.z > 1) return false;
    if (scratch.x < -margins.left || scratch.x > margins.right) return false;
    if (scratch.y > margins.top || scratch.y < -margins.bottom) return false;
  }
  return true;
}

/**
 * Fit like `fitFixedCamera`, then protect extreme layouts:
 * - raise `camera.far` so the furthest framed point is always inside the
 *   frustum (and `near` stays at the editor's default 0.1);
 * - if even fitFixedCamera's 180-unit fallback cannot frame every point
 *   (very narrow viewport + large spread), keep backing the camera off along
 *   the same direction until all points sit inside the margins.
 *
 * For ordinary layouts the returned camera position is identical to calling
 * fitFixedCamera directly; only far is ever lowered/raised to at least the
 * original base value.
 */
export function fitProtectedFixedCamera(
  camera: THREE.PerspectiveCamera,
  target: THREE.Vector3,
  direction: THREE.Vector3,
  points: THREE.Vector3[],
  margins: FrameMargins,
  baseFar: number,
  baseNear = 0.1,
): number {
  camera.near = baseNear;
  camera.far = baseFar;
  camera.updateProjectionMatrix();
  fitFixedCamera(camera, target, direction, points, margins);
  const dir = direction.clone().normalize();
  const scratch = new THREE.Vector3();
  const maxDistance = () => {
    let max = 0;
    for (const point of points) {
      max = Math.max(max, camera.position.distanceTo(point));
    }
    return max;
  };
  camera.far = Math.max(baseFar, maxDistance() + FAR_MARGIN);
  camera.updateProjectionMatrix();
  let steps = 0;
  while (
    !allPointsFit(camera, points, margins, scratch) &&
    steps < MAX_EXPAND_STEPS
  ) {
    steps++;
    const distance = Math.max(camera.position.distanceTo(target), 2);
    camera.position
      .copy(target)
      .addScaledVector(dir, distance * 1.25);
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
    camera.far = Math.max(baseFar, maxDistance() + FAR_MARGIN);
    camera.updateProjectionMatrix();
  }
  camera.updateMatrixWorld(true);
  return camera.far;
}
