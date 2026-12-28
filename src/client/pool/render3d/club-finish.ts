import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { PoolTableLayout } from "../../../domain/pool/table";

// Wood grain follows the long axis of each individual cap, including the short rails.
export function walnutGrain() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#6e3621";
  ctx.fillRect(0, 0, 512, 96);
  for (let i = 0; i < 192; i++) {
    const y = i / 2;
    ctx.strokeStyle = i % 3 ? "rgba(53,14,5,.21)" : "rgba(255,186,104,.21)";
    ctx.lineWidth = 0.8 + 0.5 * Math.sin(i * 3.4);
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 4) {
      const wave = (x * Math.PI) / 256;
      ctx.lineTo(
        x,
        y + 3 * Math.sin(wave + y * 0.1) + 1.5 * Math.sin(3 * wave + y * 0.06),
      );
    }
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function clubTrim(layout: PoolTableLayout, simple: boolean) {
  const group = new THREE.Group();
  group.name = "Walnut surround";
  const {
    railThickness: inner,
    railHeight: height,
    pocketRadius,
  } = layout.table;
  const outer = 0.105;
  const caps: THREE.BufferGeometry[] = [],
    inlays: THREE.BufferGeometry[] = [],
    leather: THREE.BufferGeometry[] = [];
  // Back the actual rail endpoints, keeping the cushion faces and jaws untouched.
  for (const {
    points: [a, b],
  } of layout.rails) {
    const horizontal = a.y === b.y;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const nx = horizontal ? 0 : Math.sign(a.x);
    const nz = horizontal ? Math.sign(a.y) : 0;
    const angle = horizontal ? 0 : Math.PI / 2;
    const x = (a.x + b.x) / 2,
      z = (a.y + b.y) / 2;
    const offset = (inner + outer) / 2;
    caps.push(
      new RoundedBoxGeometry(
        length,
        height + 0.07,
        outer - inner,
        simple ? 1 : 2,
        0.006,
      )
        .rotateY(angle)
        .translate(x + nx * offset, -0.005, z + nz * offset),
    );
    if (!simple) {
      inlays.push(
        new THREE.BoxGeometry(length, 0.001, 0.004)
          .rotateY(angle)
          .translate(
            x + nx * (outer - 0.013),
            height + 0.0002,
            z + nz * (outer - 0.013),
          ),
      );
    }
  }

  // Leather pocket casings frame the collars without hiding the rounded lip.
  const gap = layout.rails[0].points[0].x + layout.table.width / 2;
  const cut = pocketRadius * 1.55;
  const quadratic = (
    from: [number, number],
    control: [number, number],
    to: [number, number],
    steps = 6,
  ) =>
    Array.from({ length: steps }, (_, index) => {
      const t = (index + 1) / steps,
        u = 1 - t;
      return [
        u * u * from[0] + 2 * u * t * control[0] + t * t * to[0],
        u * u * from[1] + 2 * u * t * control[1] + t * t * to[1],
      ] as [number, number];
    });
  const arcPoints = (
    radius: number,
    from: number,
    to: number,
    steps = 28,
  ) =>
    Array.from({ length: steps }, (_, index) => {
      const angle = from + ((to - from) * (index + 1)) / steps;
      return [radius * Math.cos(angle), radius * Math.sin(angle)] as [
        number,
        number,
      ];
    });
  const cuffShape = (
    points: [number, number][],
    toShape: (u: number, v: number) => [number, number],
  ) => {
    const shape = new THREE.Shape();
    points.forEach(([u, v], index) => {
      const [x, z] = toShape(u, v);
      if (index === 0) shape.moveTo(x, -z);
      else shape.lineTo(x, -z);
    });
    shape.closePath();
    return shape;
  };
  const leatherShapes: THREE.Shape[] = [];
  for (const pocket of layout.pockets) {
    const corner = pocket.x !== 0;
    if (corner) {
      const sx = Math.sign(pocket.x),
        sy = Math.sign(pocket.y),
        outerCuff = 0.108,
        cornerRound = 0.026,
        edge = 0.005;
      const toShape = (u: number, v: number) =>
        [pocket.x + sx * u, pocket.y + sy * v] as [number, number];
      const arcX = Math.sqrt(cut * cut - edge * edge);
      const points: [number, number][] = [
        [-gap, edge],
        [-gap, outerCuff - cornerRound],
        ...quadratic(
          [-gap, outerCuff - cornerRound],
          [-gap, outerCuff],
          [-gap + cornerRound, outerCuff],
        ),
        [outerCuff - cornerRound, outerCuff],
        ...quadratic(
          [outerCuff - cornerRound, outerCuff],
          [outerCuff, outerCuff],
          [outerCuff, outerCuff - cornerRound],
        ),
        [outerCuff, -gap],
        [edge, -gap],
        [edge, -arcX],
        ...arcPoints(
          cut,
          Math.atan2(-arcX, edge),
          Math.PI - Math.atan2(edge, arcX),
        ).slice(0, -1),
        [-arcX, edge],
      ];
      leatherShapes.push(cuffShape(points, toShape));
    } else {
      const sy = Math.sign(pocket.y),
        halfWidth = pocketRadius * 1.55 + 0.016,
        inner = 0.022,
        outerCuff = 0.112,
        round = 0.016,
        arcX = Math.sqrt(cut * cut - inner * inner),
        start = Math.asin(inner / cut);
      const toShape = (u: number, v: number) =>
        [pocket.x + u, pocket.y + sy * v] as [number, number];
      const points: [number, number][] = [
        [-halfWidth, inner],
        [-halfWidth, outerCuff - round],
        ...quadratic(
          [-halfWidth, outerCuff - round],
          [-halfWidth, outerCuff],
          [-halfWidth + round, outerCuff],
        ),
        [halfWidth - round, outerCuff],
        ...quadratic(
          [halfWidth - round, outerCuff],
          [halfWidth, outerCuff],
          [halfWidth, outerCuff - round],
        ),
        [halfWidth, inner],
        [arcX, inner],
        ...arcPoints(cut, start, Math.PI - start).slice(0, -1),
        [-arcX, inner],
      ];
      leatherShapes.push(cuffShape(points, toShape));
    }
  }
  for (const shape of leatherShapes) {
    leather.push(
      new THREE.ExtrudeGeometry(shape, {
        depth: height + 0.067,
        curveSegments: 8,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelThickness: 0.003,
        bevelSize: 0.002,
      })
        .rotateX(-Math.PI / 2)
        .translate(0, -0.069, 0),
    );
  }

  const batch = (
    parts: THREE.BufferGeometry[],
    params: THREE.MeshStandardMaterialParameters,
  ) => {
    const mesh = new THREE.Mesh(
      mergeGeometries(parts),
      new THREE.MeshStandardMaterial(params),
    );
    mesh.receiveShadow = true;
    group.add(mesh);
    for (const part of parts) part.dispose();
  };
  batch(caps, { map: walnutGrain(), roughness: 0.44, metalness: 0.14 });
  batch(leather, { color: "#3d281d", roughness: 0.56 });
  if (inlays.length)
    batch(inlays, { color: "#edbc68", roughness: 0.32, metalness: 0.36 });
  return group;
}

// Cuts smooth circular openings into the cloth so the pocket wells are real holes.
export function clothPocketMask(layout: PoolTableLayout) {
  const { width: w, height: h, pocketRadius } = layout.table;
  const size = 1024;
  const height = Math.round((size * h) / w);
  const data = new Uint8Array(size * height * 4);
  const radius = pocketRadius * 1.035;
  const feather = Math.max(w / size, h / height) * 1.4;
  for (let row = 0; row < height; row++) {
    const z = ((row + 0.5) / height) * h - h / 2;
    for (let col = 0; col < size; col++) {
      const x = ((col + 0.5) / size) * w - w / 2;
      let distance = Number.POSITIVE_INFINITY;
      for (const pocket of layout.pockets)
        distance = Math.min(
          distance,
          Math.hypot(x - pocket.x, z - pocket.y) - radius,
        );
      const alpha = Math.max(0, Math.min(1, distance / feather + 0.5));
      const value = Math.round(alpha * 255);
      const index = (row * size + col) * 4;
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
      data[index + 3] = 255;
    }
  }
  const mask = new THREE.DataTexture(data, size, height, THREE.RGBAFormat);
  mask.minFilter = THREE.LinearFilter;
  mask.magFilter = THREE.LinearFilter;
  mask.wrapS = mask.wrapT = THREE.ClampToEdgeWrapping;
  mask.needsUpdate = true;
  return mask;
}

function lathe(
  profile: [number, number][],
  segments: number,
): THREE.BufferGeometry {
  const curve = new THREE.SplineCurve(
    profile.map(([x, y]) => new THREE.Vector2(x, y)),
  );
  return new THREE.LatheGeometry(curve.getPoints(28), segments);
}

function mergedAt(
  geometry: THREE.BufferGeometry,
  layout: PoolTableLayout,
): THREE.BufferGeometry {
  const parts = layout.pockets.map((pocket) =>
    geometry.clone().translate(pocket.x, 0, pocket.y),
  );
  const merged = mergeGeometries(parts)!;
  for (const part of parts) part.dispose();
  geometry.dispose();
  return merged;
}

// Turned leather collars and dark tapered wells, rendered as two batches.
export function clubPockets(layout: PoolTableLayout, simple: boolean) {
  const group = new THREE.Group();
  group.name = "Pocket assemblies";
  const radius = layout.table.pocketRadius;
  const segments = simple ? 24 : 56;
  const lip = lathe(
    [
      [radius * 0.988, -0.009],
      [radius * 0.982, -0.001],
      [radius * 0.988, 0.005],
      [radius * 1.02, 0.009],
      [radius * 1.078, 0.0108],
      [radius * 1.165, 0.0101],
      [radius * 1.26, 0.0074],
      [radius * 1.355, 0.0039],
      [radius * 1.43, 0.0014],
      [radius * 1.48, 0.0002],
    ],
    segments,
  );
  const lipMesh = new THREE.Mesh(
    mergedAt(lip, layout),
    new THREE.MeshStandardMaterial({
      color: "#4a2f20",
      roughness: 0.44,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  );
  lipMesh.name = "Pocket collars";
  lipMesh.receiveShadow = true;
  group.add(lipMesh);

  const wellBody = lathe(
    [
      [radius * 1.065, 0.001],
      [radius * 1.025, -0.004],
      [radius * 0.985, -0.014],
      [radius * 0.915, -0.03],
      [radius * 0.79, -0.045],
      [radius * 0.58, -0.057],
      [radius * 0.28, -0.064],
      [0.0001, -0.066],
    ],
    segments,
  );
  const wellFloor = new THREE.CircleGeometry(radius * 0.36, segments)
    .rotateX(-Math.PI / 2)
    .translate(0, -0.0652, 0);
  const well = mergeGeometries([wellBody, wellFloor])!;
  wellBody.dispose();
  wellFloor.dispose();
  const wellPositions = well.getAttribute("position");
  const wellColors = new Float32Array(wellPositions.count * 3);
  for (let index = 0; index < wellPositions.count; index++) {
    const depth = Math.min(
      1,
      Math.max(0, -wellPositions.getY(index) / 0.058),
    );
    const shade = 0.03 - depth * 0.026;
    wellColors.set(
      [shade * 1.14, shade, shade * 0.94],
      index * 3,
    );
  }
  well.setAttribute("color", new THREE.BufferAttribute(wellColors, 3));
  const wellMesh = new THREE.Mesh(
    mergedAt(well, layout),
    new THREE.MeshStandardMaterial({
      color: "#8a8a8a",
      vertexColors: true,
      roughness: 0.92,
      metalness: 0,
      side: THREE.DoubleSide,
    }),
  );
  wellMesh.name = "Pocket wells";
  wellMesh.receiveShadow = true;
  group.add(wellMesh);

  // Soft occlusion ring blends the collar into the cloth.
  const shadowSize = 64;
  const shadow = new Uint8Array(shadowSize * shadowSize * 4);
  for (let row = 0; row < shadowSize; row++) {
    for (let col = 0; col < shadowSize; col++) {
      const x = ((col + 0.5) / shadowSize) * 2 - 1;
      const y = ((row + 0.5) / shadowSize) * 2 - 1;
      const distance = Math.hypot(x, y);
      const edge = Math.max(
        0,
        Math.min(1, (1 - distance) / 0.18),
      );
      const inner = Math.max(0, Math.min(1, (distance - 0.53) / 0.12));
      const alpha = Math.min(inner, edge) * 0.42;
      const index = (row * shadowSize + col) * 4;
      shadow[index] = 0;
      shadow[index + 1] = 0;
      shadow[index + 2] = 0;
      shadow[index + 3] = Math.round(alpha * 255);
    }
  }
  const shadowTexture = new THREE.DataTexture(
    shadow,
    shadowSize,
    shadowSize,
    THREE.RGBAFormat,
  );
  shadowTexture.minFilter = THREE.LinearFilter;
  shadowTexture.magFilter = THREE.LinearFilter;
  shadowTexture.needsUpdate = true;
  const shadowGeometry = new THREE.PlaneGeometry(radius * 4.6, radius * 4.6)
    .rotateX(-Math.PI / 2)
    .translate(0, 0.0013, 0);
  const shadowMesh = new THREE.Mesh(
    mergedAt(shadowGeometry, layout),
    new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  shadowMesh.name = "Pocket contact shadows";
  shadowMesh.renderOrder = 1;
  group.add(shadowMesh);
  return group;
}

// One draw for the whole rack. The discs stay horizontal while the balls rotate.
export function ballContacts(balls: Map<number, THREE.Mesh>, radius: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, "rgba(0,0,0,.88)");
  gradient.addColorStop(0.28, "rgba(0,0,0,.54)");
  gradient.addColorStop(0.62, "rgba(0,0,0,.12)");
  gradient.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(radius * 3.6, radius * 3.6).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
    }),
    balls.size,
  );
  mesh.name = "Ball contacts";
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const matrix = new THREE.Matrix4();
  function update() {
    let count = 0;
    for (const ball of balls.values()) {
      if (
        !ball.visible ||
        ball.position.y > radius * 1.1 ||
        ball.position.y < radius * 0.86 ||
        ball.scale.x < 1
      )
        continue;
      mesh.setMatrixAt(
        count++,
        matrix.makeTranslation(ball.position.x, 0.003, ball.position.z),
      );
    }
    mesh.count = count;
    mesh.instanceMatrix.needsUpdate = true;
  }
  update();
  return { mesh, update };
}

// Only bake rail occlusion into the cloth. The light distribution and
// reflections come from the same overhead fixture as the moving balls.
export function litCloth(width: number, depth: number) {
  const bed = new THREE.PlaneGeometry(width, depth, 112, 64);
  const positions = bed.getAttribute("position");
  const colors = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i++) {
    const x = Math.abs(positions.getX(i)) / (width / 2);
    const z = Math.abs(positions.getY(i)) / (depth / 2);
    const edge = Math.min((1 - x) * width, (1 - z) * depth) / 2;
    const value = 1 - 0.55 * Math.exp(-Math.max(edge, 0) / 0.026);
    colors.set([value, value, value], i * 3);
  }
  bed.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return bed.rotateX(-Math.PI / 2);
}
