import * as THREE from "three";

export type Point2 = [number, number];

export function roundPolygonPoints(
  points: Point2[],
  radius: number,
  steps = 5,
): Point2[] {
  if (points.length < 3 || radius <= 0) return points;
  const result: Point2[] = [];
  const count = points.length;
  for (let index = 0; index < count; index++) {
    const previous = points[(index + count - 1) % count];
    const current = points[index];
    const next = points[(index + 1) % count];
    const prevLength = Math.hypot(
      previous[0] - current[0],
      previous[1] - current[1],
    );
    const nextLength = Math.hypot(next[0] - current[0], next[1] - current[1]);
    if (prevLength < 1e-5 || nextLength < 1e-5) continue;
    const trim = Math.min(radius, prevLength / 2, nextLength / 2);
    const start: Point2 = [
      current[0] + ((previous[0] - current[0]) / prevLength) * trim,
      current[1] + ((previous[1] - current[1]) / prevLength) * trim,
    ];
    const end: Point2 = [
      current[0] + ((next[0] - current[0]) / nextLength) * trim,
      current[1] + ((next[1] - current[1]) / nextLength) * trim,
    ];
    for (let step = 0; step <= steps; step++) {
      const t = step / steps;
      const inv = 1 - t;
      result.push([
        inv * inv * start[0] + 2 * inv * t * current[0] + t * t * end[0],
        inv * inv * start[1] + 2 * inv * t * current[1] + t * t * end[1],
      ]);
    }
  }
  return result;
}

export function starPolygonPoints(
  outerRadius: number,
  innerRadius: number,
  rotation = -Math.PI / 2,
): Point2[] {
  const points: Point2[] = [];
  for (let index = 0; index < 12; index++) {
    const radius = index % 2 === 0 ? outerRadius : innerRadius;
    const angle = rotation + (index * Math.PI) / 6;
    points.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
  }
  return points;
}

export function roundedRectPoints(
  cx: number,
  cz: number,
  width: number,
  depth: number,
  radius: number,
  segments = 5,
): Point2[] {
  const halfWidth = width / 2;
  const halfDepth = depth / 2;
  const corner = Math.min(radius, halfWidth, halfDepth);
  const points: Point2[] = [];
  const corners: { x: number; z: number; start: number }[] = [
    { x: cx + halfWidth - corner, z: cz - halfDepth + corner, start: -Math.PI / 2 },
    { x: cx + halfWidth - corner, z: cz + halfDepth - corner, start: 0 },
    { x: cx - halfWidth + corner, z: cz + halfDepth - corner, start: Math.PI / 2 },
    { x: cx - halfWidth + corner, z: cz - halfDepth + corner, start: Math.PI },
  ];
  for (const item of corners) {
    for (let step = 0; step <= segments; step++) {
      const angle = item.start + (step / segments) * (Math.PI / 2);
      points.push([
        item.x + Math.cos(angle) * corner,
        item.z + Math.sin(angle) * corner,
      ]);
    }
  }
  return points;
}

export function shapeFromXZ(points: Point2[]): THREE.Shape {
  const shape = new THREE.Shape();
  points.forEach(([x, z], index) => {
    if (index === 0) shape.moveTo(x, -z);
    else shape.lineTo(x, -z);
  });
  shape.closePath();
  return shape;
}

export interface ExtrudeOptions {
  depth: number;
  bevel?: number;
  bevelSize?: number;
  bevelThickness?: number;
  curveSegments?: number;
}

export function extrudeXZ(
  input: THREE.Shape | Point2[],
  options: ExtrudeOptions,
): THREE.ExtrudeGeometry {
  const shape = Array.isArray(input) ? shapeFromXZ(input) : input;
  const bevel = options.bevel ?? 0;
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: options.depth,
    steps: 1,
    curveSegments: options.curveSegments ?? 8,
    bevelEnabled: bevel > 0,
    bevelSize: options.bevelSize ?? bevel,
    bevelThickness: options.bevelThickness ?? bevel,
    bevelSegments: 2,
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.computeBoundingBox();
  return geometry;
}

export function shapeGeometryXZ(points: Point2[], y = 0): THREE.ShapeGeometry {
  const geometry = new THREE.ShapeGeometry(shapeFromXZ(points), 8);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, y, 0);
  geometry.computeBoundingBox();
  return geometry;
}

export function planarUV(geometry: THREE.BufferGeometry, size: number, center = 0) {
  const position = geometry.getAttribute("position");
  const uv = new Float32Array(position.count * 2);
  for (let index = 0; index < position.count; index++) {
    uv[index * 2] = (position.getX(index) - center) / size + 0.5;
    uv[index * 2 + 1] = (position.getZ(index) - center) / size + 0.5;
  }
  geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geometry;
}

export function alignTop(geometry: THREE.BufferGeometry, top: number) {
  geometry.computeBoundingBox();
  const max = geometry.boundingBox?.max.y ?? 0;
  geometry.translate(0, top - max, 0);
  return geometry;
}

export function alignBottom(geometry: THREE.BufferGeometry, bottom: number) {
  geometry.computeBoundingBox();
  const min = geometry.boundingBox?.min.y ?? 0;
  geometry.translate(0, bottom - min, 0);
  return geometry;
}

const textureCache = new Map<string, Promise<THREE.Texture | null>>();

export function loadPublicTexture(
  url: string,
  repeat?: [number, number],
): Promise<THREE.Texture | null> {
  const key = `${url}|${repeat?.join("x") ?? ""}`;
  const cached = textureCache.get(key);
  if (cached) return cached;
  const promise = new Promise<THREE.Texture | null>((resolve) => {
    if (typeof document === "undefined") {
      resolve(null);
      return;
    }
    new THREE.TextureLoader().load(
      url,
      (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        if (repeat) texture.repeat.set(repeat[0], repeat[1]);
        texture.anisotropy = 8;
        resolve(texture);
      },
      undefined,
      () => resolve(null),
    );
  });
  textureCache.set(key, promise);
  return promise;
}

export function canvasTexture(
  width: number,
  height: number,
  paint: (context: CanvasRenderingContext2D, width: number, height: number) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) paint(context, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

let shadowTexture: THREE.CanvasTexture | null = null;

export function softShadowTexture(): THREE.CanvasTexture {
  if (shadowTexture) return shadowTexture;
  shadowTexture = canvasTexture(128, 128, (context, width, height) => {
    const gradient = context.createRadialGradient(
      width / 2,
      height / 2,
      0,
      width / 2,
      height / 2,
      width / 2,
    );
    gradient.addColorStop(0, "rgb(0 0 0 / 0.62)");
    gradient.addColorStop(0.52, "rgb(0 0 0 / 0.32)");
    gradient.addColorStop(1, "rgb(0 0 0 / 0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  });
  return shadowTexture;
}

export function createContactShadow(size: number, opacity = 0.32) {
  const geometry = new THREE.PlaneGeometry(size, size);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    map: softShadowTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 1;
  return mesh;
}

export function disposeObject3D(root: THREE.Object3D, keep?: Set<unknown>) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const attached = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    for (const material of attached) {
      if (!material) continue;
      materials.add(material);
      const record = material as unknown as Record<string, unknown>;
      for (const value of Object.values(record)) {
        if (value instanceof THREE.Texture) textures.add(value);
      }
    }
  });
  for (const geometry of geometries) if (!keep?.has(geometry)) geometry.dispose();
  for (const material of materials) if (!keep?.has(material)) material.dispose();
  for (const texture of textures) if (!keep?.has(texture)) texture.dispose();
  textureCache.clear();
  shadowTexture = null;
}

export function clearGroup(
  group: THREE.Group,
  dispose = true,
  keep?: Set<unknown>,
) {
  for (const child of [...group.children]) {
    group.remove(child);
    if (dispose) disposeObject3D(child, keep);
  }
}

export interface FrameMargins {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export function fitFixedCamera(
  camera: THREE.PerspectiveCamera,
  target: THREE.Vector3,
  direction: THREE.Vector3,
  points: THREE.Vector3[],
  margins: FrameMargins,
) {
  const dir = direction.clone().normalize();
  camera.updateProjectionMatrix();
  const fits = (distance: number) => {
    camera.position.copy(target).addScaledVector(dir, distance);
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();
    const projected = new THREE.Vector3();
    for (const point of points) {
      projected.copy(point).project(camera);
      if (projected.z < -1 || projected.z > 1) return false;
      if (projected.x < -margins.left || projected.x > margins.right) return false;
      if (projected.y > margins.top || projected.y < -margins.bottom) return false;
    }
    return true;
  };
  let near = 2;
  let far = 90;
  camera.position.copy(target).addScaledVector(dir, far);
  camera.lookAt(target);
  camera.updateMatrixWorld(true);
  if (!fits(far)) {
    camera.position.copy(target).addScaledVector(dir, far * 2);
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
    return far * 2;
  }
  for (let step = 0; step < 28; step++) {
    const middle = (near + far) / 2;
    if (fits(middle)) far = middle;
    else near = middle;
  }
  camera.position.copy(target).addScaledVector(dir, far);
  camera.lookAt(target);
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  return far;
}

export interface ScreenPoint {
  x: number;
  y: number;
  visible: boolean;
}

export function projectToScreen(
  point: THREE.Vector3,
  camera: THREE.Camera,
  width: number,
  height: number,
): ScreenPoint {
  const projected = point.clone().project(camera);
  return {
    x: (projected.x * 0.5 + 0.5) * width,
    y: (-projected.y * 0.5 + 0.5) * height,
    visible: projected.z > -1 && projected.z < 1,
  };
}

export function woodCanvasTexture(
  colors: { base: string; grain: string; light: string },
  options: { repeat: number; offset?: number; seed?: number } = { repeat: 0.08 },
): THREE.CanvasTexture {
  const texture = canvasTexture(1024, 1024, (context, width, height) => {
    context.fillStyle = colors.base;
    context.fillRect(0, 0, width, height);
    const random = seededRandom(options.seed ?? 7);
    for (let index = 0; index < 16; index++) {
      const y = random() * height;
      const thickness = 20 + random() * 60;
      const band = context.createLinearGradient(0, y - thickness, 0, y + thickness);
      const tone = index % 2 === 0 ? colors.grain : colors.light;
      band.addColorStop(0, "rgb(0 0 0 / 0)");
      band.addColorStop(0.5, tone);
      band.addColorStop(1, "rgb(0 0 0 / 0)");
      context.globalAlpha = 0.16 + random() * 0.12;
      context.fillStyle = band;
      context.fillRect(0, y - thickness, width, thickness * 2);
    }
    context.globalAlpha = 1;
    for (let index = 0; index < 240; index++) {
      const baseY = random() * height;
      const amplitude = 5 + random() * 18;
      const frequency = 1 + Math.floor(random() * 3);
      const phase = random() * Math.PI * 2;
      const grain = random() > 0.45;
      context.strokeStyle = grain ? colors.grain : colors.light;
      context.globalAlpha = grain ? 0.12 + random() * 0.16 : 0.1 + random() * 0.12;
      context.lineWidth = 0.7 + random() * 1.8;
      context.beginPath();
      for (let x = -16; x <= width + 16; x += 16) {
        const y =
          baseY +
          Math.sin((x / width) * Math.PI * 2 * frequency + phase) * amplitude +
          Math.sin((x / width) * Math.PI * 2 * frequency * 2.7 + phase * 1.7) *
            amplitude *
            0.26;
        if (x === -16) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.stroke();
    }
    context.globalAlpha = 1;
    for (let knot = 0; knot < 3; knot++) {
      const cx = random() * width;
      const cy = random() * height;
      for (let ring = 0; ring < 5; ring++) {
        context.strokeStyle = colors.grain;
        context.globalAlpha = 0.16 - ring * 0.02;
        context.lineWidth = 1.4;
        context.beginPath();
        context.ellipse(
          cx,
          cy,
          10 + ring * 9 + random() * 3,
          6 + ring * 5 + random() * 2,
          0.2,
          0,
          Math.PI * 2,
        );
        context.stroke();
      }
    }
    context.globalAlpha = 1;
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(options.repeat, options.repeat);
  texture.offset.set(options.offset ?? 0.5, options.offset ?? 0.5);
  texture.anisotropy = 8;
  return texture;
}

export function seededRandom(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}
