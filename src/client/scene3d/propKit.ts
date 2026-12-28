import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  canvasTexture,
  seededRandom,
  softShadowTexture,
  woodCanvasTexture,
} from "./toyTable";

export function propMatrix(
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = sx,
  sz = sx,
): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz),
  );
}

export function multiplyMatrix(
  parent: THREE.Matrix4,
  child: THREE.Matrix4,
): THREE.Matrix4 {
  return parent.clone().multiply(child);
}

interface PartFlags {
  cast?: boolean;
  receive?: boolean;
  order?: number;
}

interface Bucket {
  material: THREE.Material;
  cast: boolean;
  receive: boolean;
  order: number;
  geometries: THREE.BufferGeometry[];
}

export class PropBuilder {
  readonly group = new THREE.Group();
  readonly bounds = new THREE.Box3();
  private buckets = new Map<string, Bucket>();

  constructor(private shadowMat: THREE.Material) {}

  add(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    matrix: THREE.Matrix4,
    flags: PartFlags = {},
  ): this {
    const normalized = this.normalize(geometry, matrix);
    const cast = flags.cast ?? true;
    const receive = flags.receive ?? true;
    const order = flags.order ?? 0;
    const key = `${material.uuid}:${cast ? 1 : 0}:${receive ? 1 : 0}:${order}`;
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { material, cast, receive, order, geometries: [] };
      this.buckets.set(key, bucket);
    }
    bucket.geometries.push(normalized);
    return this;
  }

  addMesh(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    matrix: THREE.Matrix4,
    flags: PartFlags = {},
  ): THREE.Mesh {
    const normalized = this.normalize(geometry, matrix);
    const mesh = new THREE.Mesh(normalized, material);
    mesh.castShadow = flags.cast ?? true;
    mesh.receiveShadow = flags.receive ?? true;
    mesh.renderOrder = flags.order ?? 0;
    this.group.add(mesh);
    return mesh;
  }

  addShadow(
    x: number,
    z: number,
    width: number,
    depth: number,
    y = 0,
    parent?: THREE.Matrix4,
  ) {
    const plane = new THREE.PlaneGeometry(1, 1);
    const local = propMatrix(x, y + 0.014, z, -Math.PI / 2, 0, 0, width, depth, 1);
    return this.add(
      plane,
      this.shadowMat,
      parent ? parent.clone().multiply(local) : local,
      { cast: false, receive: false, order: 1 },
    );
  }

  finish(): THREE.Group {
    for (const bucket of this.buckets.values()) {
      const merged =
        bucket.geometries.length === 1
          ? bucket.geometries[0]
          : mergeGeometries(bucket.geometries, false);
      for (const geometry of bucket.geometries) {
        if (geometry !== merged) geometry.dispose();
      }
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, bucket.material);
      mesh.castShadow = bucket.cast;
      mesh.receiveShadow = bucket.receive;
      mesh.renderOrder = bucket.order;
      this.group.add(mesh);
    }
    this.buckets.clear();
    return this.group;
  }

  private normalize(
    geometry: THREE.BufferGeometry,
    matrix: THREE.Matrix4,
  ): THREE.BufferGeometry {
    const normalized = geometry.index
      ? geometry.toNonIndexed()
      : geometry.clone();
    for (const name of Object.keys(normalized.attributes)) {
      if (name !== "position" && name !== "normal" && name !== "uv") {
        normalized.deleteAttribute(name);
      }
    }
    if (!normalized.getAttribute("uv")) {
      const count = normalized.getAttribute("position").count;
      normalized.setAttribute(
        "uv",
        new THREE.BufferAttribute(new Float32Array(count * 2), 2),
      );
    }
    normalized.applyMatrix4(matrix);
    normalized.computeBoundingBox();
    if (normalized.boundingBox) this.bounds.union(normalized.boundingBox);
    return normalized;
  }
}

export function tileTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(512, 512, (context, width, height) => {
    const tiles = 5;
    const size = width / tiles;
    const random = seededRandom(4107);
    context.fillStyle = "#628d89";
    context.fillRect(0, 0, width, height);
    for (let row = 0; row < tiles; row++) {
      for (let column = 0; column < tiles; column++) {
        const x = column * size + 4;
        const y = row * size + 4;
        const s = size - 8;
        const accent = (row * 4 + column) % 7 === 3;
        const shade = random();
        const base = accent
          ? [96 + shade * 12, 162 + shade * 12, 168 + shade * 12]
          : [186 + shade * 12, 208 + shade * 10, 201 + shade * 10];
        const gradient = context.createLinearGradient(x, y, x + s, y + s);
        gradient.addColorStop(
          0,
          `rgb(${Math.round(base[0])} ${Math.round(base[1])} ${Math.round(base[2])})`,
        );
        gradient.addColorStop(
          1,
          `rgb(${Math.round(base[0] - 26)} ${Math.round(base[1] - 26)} ${Math.round(base[2] - 24)})`,
        );
        context.fillStyle = gradient;
        context.beginPath();
        context.roundRect(x, y, s, s, 9);
        context.fill();
        context.strokeStyle = "rgb(255 255 255 / 0.3)";
        context.lineWidth = 2;
        context.beginPath();
        context.moveTo(x + 10, y + 5);
        context.lineTo(x + s - 10, y + 5);
        context.stroke();
        context.fillStyle = "rgb(40 80 82 / 0.16)";
        context.beginPath();
        context.arc(x + s * 0.5, y + s * 0.5, s * 0.1, 0, Math.PI * 2);
        context.fill();
      }
    }
    for (let index = 0; index < 900; index++) {
      context.fillStyle =
        index % 3 === 0
          ? "rgb(255 255 255 / 0.07)"
          : "rgb(40 70 70 / 0.06)";
      context.fillRect(random() * width, random() * height, 1.5, 1.5);
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function waterTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(512, 512, (context, width, height) => {
    const gradient = context.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, "#1b6d80");
    gradient.addColorStop(0.5, "#105266");
    gradient.addColorStop(1, "#093b50");
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
    const random = seededRandom(9127);
    context.fillStyle = "rgb(3 32 46 / 0.24)";
    for (let index = 0; index < 10; index++) {
      context.beginPath();
      context.ellipse(
        random() * width,
        random() * height,
        36 + random() * 78,
        20 + random() * 44,
        random() * Math.PI,
        0,
        Math.PI * 2,
      );
      context.fill();
    }
    // Soft, low-contrast ripples instead of bright cartoon squiggles
    const ripples = (offset: number, lineWidth: number, style: string) => {
      context.strokeStyle = style;
      context.lineWidth = lineWidth;
      context.lineCap = "round";
      const rows = 5;
      for (let row = 0; row < rows; row++) {
        const baseY = ((row + 0.5) / rows) * height + offset;
        for (const wrap of [-height, 0, height]) {
          context.beginPath();
          const phase = row * 1.7 + offset * 0.02;
          const frequency = 1 + (row % 2);
          for (let x = -24; x <= width + 24; x += 8) {
            const u = (x / width) * Math.PI * 2;
            const y =
              baseY +
              wrap +
              Math.sin(u * frequency + phase) * 20 +
              Math.sin(u * (frequency + 2) - phase * 1.3) * 9;
            if (x === -24) context.moveTo(x, y);
            else context.lineTo(x, y);
          }
          context.stroke();
        }
      }
    };
    context.save();
    context.filter = "blur(2.4px)";
    ripples(0, 4.2, "rgb(126 210 212 / 0.15)");
    ripples(15, 2.2, "rgb(184 236 232 / 0.18)");
    ripples(-11, 1.4, "rgb(224 250 248 / 0.08)");
    context.restore();
    for (let index = 0; index < 28; index++) {
      context.fillStyle = "rgb(224 250 248 / 0.16)";
      context.beginPath();
      context.arc(
        random() * width,
        random() * height,
        0.7 + random() * 1.3,
        0,
        Math.PI * 2,
      );
      context.fill();
    }
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function stripeTexture(colors: string[], stripes = 8): THREE.CanvasTexture {
  const texture = canvasTexture(512, 64, (context, width, height) => {
    const step = width / stripes;
    for (let index = 0; index < stripes; index++) {
      context.fillStyle = colors[index % colors.length];
      context.fillRect(index * step - 1, 0, step + 2, height);
    }
    const shade = context.createLinearGradient(0, 0, 0, height);
    shade.addColorStop(0, "rgb(255 255 255 / 0.28)");
    shade.addColorStop(0.45, "rgb(255 255 255 / 0)");
    shade.addColorStop(1, "rgb(0 0 0 / 0.2)");
    context.fillStyle = shade;
    context.fillRect(0, 0, width, height);
  });
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

export function beachBallTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 256, (context, width, height) => {
    const bands = ["#e65044", "#f8f1df", "#2aa29b", "#f8f1df", "#efb83c", "#f8f1df"];
    const step = width / bands.length;
    bands.forEach((color, index) => {
      context.fillStyle = color;
      context.fillRect(index * step - 1, 0, step + 2, height);
    });
    context.fillStyle = "#f7f2e4";
    context.fillRect(0, 0, width, height * 0.17);
    context.beginPath();
    context.ellipse(
      width / 2,
      height * 0.17,
      width * 0.2,
      height * 0.06,
      0,
      0,
      Math.PI * 2,
    );
    context.fill();
    context.fillRect(0, height * 0.83, width, height * 0.17);
    context.beginPath();
    context.ellipse(
      width / 2,
      height * 0.83,
      width * 0.2,
      height * 0.06,
      0,
      0,
      Math.PI * 2,
    );
    context.fill();
    context.strokeStyle = "rgb(80 56 40 / 0.2)";
    context.lineWidth = 2;
    bands.forEach((_, index) => {
      if (index === 0) return;
      context.beginPath();
      context.moveTo(index * step, 0);
      context.lineTo(index * step, height);
      context.stroke();
    });
  });
}

export function clockFaceTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (context, width, height) => {
    const background = context.createRadialGradient(
      width * 0.42,
      height * 0.38,
      8,
      width / 2,
      height / 2,
      width / 2,
    );
    background.addColorStop(0, "#fffdf4");
    background.addColorStop(0.72, "#f3ead6");
    background.addColorStop(1, "#ddcfae");
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
    context.strokeStyle = "rgb(70 54 44 / 0.75)";
    context.lineWidth = 3;
    context.beginPath();
    context.arc(width / 2, height / 2, 112, 0, Math.PI * 2);
    context.stroke();
    for (let tick = 0; tick < 60; tick++) {
      const angle = (tick / 60) * Math.PI * 2;
      const major = tick % 5 === 0;
      const inner = major ? 86 : 97;
      context.strokeStyle = major
        ? "rgb(60 46 40 / 0.92)"
        : "rgb(60 46 40 / 0.42)";
      context.lineWidth = major ? 6 : 2.5;
      context.beginPath();
      context.moveTo(
        width / 2 + Math.cos(angle) * inner,
        height / 2 + Math.sin(angle) * inner,
      );
      context.lineTo(
        width / 2 + Math.cos(angle) * 107,
        height / 2 + Math.sin(angle) * 107,
      );
      context.stroke();
    }
    context.fillStyle = "#3d312c";
    context.font = "700 34px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    const numerals: [string, number, number][] = [
      ["12", 0, -74],
      ["3", 76, 0],
      ["6", 0, 76],
      ["9", -76, 0],
    ];
    for (const [text, dx, dy] of numerals) {
      context.fillText(text, width / 2 + dx, height / 2 + dy + 2);
    }
    context.fillStyle = "#d64a3d";
    context.beginPath();
    context.arc(width / 2, height / 2, 7, 0, Math.PI * 2);
    context.fill();
  });
}

export function globeTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 256, (context, width, height) => {
    const ocean = context.createLinearGradient(0, 0, width, height);
    ocean.addColorStop(0, "#2a79a6");
    ocean.addColorStop(0.5, "#1e668f");
    ocean.addColorStop(1, "#165073");
    context.fillStyle = ocean;
    context.fillRect(0, 0, width, height);
    const random = seededRandom(771);
    const land = [
      "#d9c38d",
      "#8fbc7e",
      "#c5aa72",
      "#a7c88f",
    ];
    const blobs: [number, number, number, number][] = [
      [0.18, 0.36, 58, 38],
      [0.24, 0.52, 40, 26],
      [0.47, 0.32, 46, 34],
      [0.52, 0.52, 34, 44],
      [0.72, 0.36, 62, 36],
      [0.8, 0.56, 34, 26],
      [0.36, 0.7, 24, 16],
      [0.62, 0.72, 26, 15],
    ];
    blobs.forEach(([cx, cy, rx, ry], index) => {
      context.fillStyle = land[index % land.length];
      context.beginPath();
      const points = 14;
      for (let i = 0; i < points; i++) {
        const angle = (i / points) * Math.PI * 2;
        const wobble = 0.72 + random() * 0.42;
        const x = cx * width + Math.cos(angle) * rx * wobble;
        const y = cy * height + Math.sin(angle) * ry * wobble;
        if (i === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      context.closePath();
      context.fill();
    });
    context.strokeStyle = "rgb(255 255 255 / 0.14)";
    context.lineWidth = 1.2;
    for (let line = 1; line < 6; line++) {
      const y = (line / 6) * height;
      context.beginPath();
      context.moveTo(0, y);
      context.lineTo(width, y);
      context.stroke();
    }
    for (let line = 1; line < 8; line++) {
      const x = (line / 8) * width;
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x, height);
      context.stroke();
    }
  });
}

export function brassDialTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (context, width, height) => {
    const background = context.createRadialGradient(
      width * 0.4,
      height * 0.36,
      6,
      width / 2,
      height / 2,
      width / 2,
    );
    background.addColorStop(0, "#fffaf0");
    background.addColorStop(0.75, "#efe0bd");
    background.addColorStop(1, "#cdb484");
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
    context.strokeStyle = "rgb(92 68 36 / 0.8)";
    for (let tick = 0; tick < 64; tick++) {
      const angle = (tick / 64) * Math.PI * 2;
      const major = tick % 8 === 0;
      context.lineWidth = major ? 4 : 1.6;
      context.beginPath();
      context.moveTo(
        width / 2 + Math.cos(angle) * (major ? 84 : 94),
        height / 2 + Math.sin(angle) * (major ? 84 : 94),
      );
      context.lineTo(
        width / 2 + Math.cos(angle) * 108,
        height / 2 + Math.sin(angle) * 108,
      );
      context.stroke();
    }
    context.fillStyle = "rgb(58 78 104 / 0.85)";
    context.font = "700 30px system-ui, sans-serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText("N", width / 2, 46);
    context.fillStyle = "#d64a3d";
    context.beginPath();
    context.moveTo(width / 2, height / 2 - 78);
    context.lineTo(width / 2 + 12, height / 2 + 4);
    context.lineTo(width / 2 - 12, height / 2 + 4);
    context.closePath();
    context.fill();
    context.fillStyle = "#2c4a72";
    context.beginPath();
    context.moveTo(width / 2, height / 2 + 78);
    context.lineTo(width / 2 + 12, height / 2 - 4);
    context.lineTo(width / 2 - 12, height / 2 - 4);
    context.closePath();
    context.fill();
    context.fillStyle = "#e2b25e";
    context.beginPath();
    context.arc(width / 2, height / 2, 10, 0, Math.PI * 2);
    context.fill();
  });
}

export function softDotTexture(): THREE.CanvasTexture {
  const texture = canvasTexture(64, 64, (context, width, height) => {
    const gradient = context.createRadialGradient(
      width / 2,
      height / 2,
      0,
      width / 2,
      height / 2,
      width / 2,
    );
    gradient.addColorStop(0, "rgb(255 250 232 / 1)");
    gradient.addColorStop(0.35, "rgb(255 246 214 / 0.6)");
    gradient.addColorStop(1, "rgb(255 246 214 / 0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  });
  return texture;
}

export function beamTexture(color = "255 238 200"): THREE.CanvasTexture {
  return canvasTexture(256, 256, (context, width, height) => {
    const horizontal = context.createLinearGradient(0, 0, width, 0);
    horizontal.addColorStop(0, "rgb(0 0 0 / 0)");
    horizontal.addColorStop(0.32, `rgb(${color} / 0.6)`);
    horizontal.addColorStop(0.72, `rgb(${color} / 0.45)`);
    horizontal.addColorStop(1, "rgb(0 0 0 / 0)");
    context.fillStyle = horizontal;
    context.fillRect(0, 0, width, height);
    const vertical = context.createLinearGradient(0, 0, 0, height);
    vertical.addColorStop(0, "rgb(0 0 0 / 0)");
    vertical.addColorStop(0.25, "rgb(0 0 0 / 0)");
    vertical.addColorStop(0.55, `rgb(${color} / 0.5)`);
    vertical.addColorStop(0.88, `rgb(${color} / 0.28)`);
    vertical.addColorStop(1, "rgb(0 0 0 / 0)");
    context.globalCompositeOperation = "destination-in";
    context.fillStyle = vertical;
    context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = "source-over";
  });
}

export function checkerTexture(cols = 6, rows = 3): THREE.CanvasTexture {
  return canvasTexture(384, 192, (context, width, height) => {
    const cell = width / cols;
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < cols; column++) {
        context.fillStyle =
          (row + column) % 2 === 0 ? "#f4eddd" : "#333a42";
        context.fillRect(column * cell, row * cell, cell + 1, cell + 1);
      }
    }
    context.strokeStyle = "rgb(255 255 255 / 0.2)";
    context.lineWidth = 2;
    context.strokeRect(2, 2, width - 4, height - 4);
  });
}

export function doorGlowTexture(): THREE.CanvasTexture {
  return canvasTexture(128, 256, (context, width, height) => {
    const background = context.createLinearGradient(0, 0, 0, height);
    background.addColorStop(0, "#fff1c4");
    background.addColorStop(0.45, "#ffd987");
    background.addColorStop(1, "#ef9f45");
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
    const glow = context.createRadialGradient(
      width / 2,
      height * 0.42,
      4,
      width / 2,
      height * 0.42,
      height * 0.62,
    );
    glow.addColorStop(0, "rgb(255 252 232 / 0.95)");
    glow.addColorStop(0.45, "rgb(255 236 190 / 0.35)");
    glow.addColorStop(1, "rgb(255 210 140 / 0)");
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);
  });
}

export interface ToyKit {
  mats: {
    shadow: THREE.MeshBasicMaterial;
    tilesBack: THREE.MeshPhysicalMaterial;
    ceramicBack: THREE.MeshPhysicalMaterial;
    leather: THREE.MeshPhysicalMaterial;
    checker: THREE.MeshStandardMaterial;
    checkerSquare: THREE.MeshStandardMaterial;
    doorGlow: THREE.MeshBasicMaterial;
    halo: THREE.MeshBasicMaterial;
    beamWarm: THREE.MeshBasicMaterial;
    beamCool: THREE.MeshBasicMaterial;
    ivory: THREE.MeshPhysicalMaterial;
    ceramic: THREE.MeshPhysicalMaterial;
    tiles: THREE.MeshPhysicalMaterial;
    water: THREE.MeshPhysicalMaterial;
    waterTexture: THREE.CanvasTexture;
    brass: THREE.MeshStandardMaterial;
    chrome: THREE.MeshStandardMaterial;
    white: THREE.MeshPhysicalMaterial;
    paper: THREE.MeshStandardMaterial;
    paperShade: THREE.MeshStandardMaterial;
    walnut: THREE.MeshPhysicalMaterial;
    oak: THREE.MeshPhysicalMaterial;
    coral: THREE.MeshPhysicalMaterial;
    coralLight: THREE.MeshPhysicalMaterial;
    teal: THREE.MeshPhysicalMaterial;
    tealDeep: THREE.MeshPhysicalMaterial;
    mustard: THREE.MeshPhysicalMaterial;
    navy: THREE.MeshPhysicalMaterial;
    sky: THREE.MeshPhysicalMaterial;
    leaf: THREE.MeshPhysicalMaterial;
    leafDark: THREE.MeshPhysicalMaterial;
    terracotta: THREE.MeshStandardMaterial;
    graphite: THREE.MeshStandardMaterial;
    pink: THREE.MeshPhysicalMaterial;
    soil: THREE.MeshStandardMaterial;
    ringStripe: THREE.MeshPhysicalMaterial;
    ball: THREE.MeshPhysicalMaterial;
    clockFace: THREE.MeshStandardMaterial;
    globe: THREE.MeshPhysicalMaterial;
    dial: THREE.MeshStandardMaterial;
    glowWarm: THREE.MeshBasicMaterial;
    glowCool: THREE.MeshBasicMaterial;
  };
}

function accent(
  color: string,
  roughness = 0.34,
  clearcoat = 0.42,
  metalness = 0.04,
) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness: 0.28,
    envMapIntensity: 0.55,
  });
}

export function createToyKit(): ToyKit {
  const water = waterTexture();
  water.repeat.set(1, 1);
  const tileCanvas = tileTexture();
  const tileBackCanvas = tileCanvas.clone();
  tileBackCanvas.needsUpdate = true;
  const shadowCanvas = softShadowTexture();
  const haloCanvas = softDotTexture();
  const kit: ToyKit = {
    mats: {
      shadow: new THREE.MeshBasicMaterial({
        map: shadowCanvas,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        toneMapped: false,
      }),
      tilesBack: new THREE.MeshPhysicalMaterial({
        map: tileBackCanvas,
        roughness: 0.64,
        metalness: 0.02,
        clearcoat: 0.1,
        clearcoatRoughness: 0.5,
        envMapIntensity: 0.2,
        side: THREE.BackSide,
      }),
      ceramicBack: new THREE.MeshPhysicalMaterial({
        color: "#e6dfcf",
        roughness: 0.6,
        metalness: 0.02,
        clearcoat: 0.1,
        clearcoatRoughness: 0.5,
        envMapIntensity: 0.2,
        side: THREE.BackSide,
      }),
      leather: new THREE.MeshPhysicalMaterial({
        color: "#b06a42",
        roughness: 0.5,
        metalness: 0.02,
        clearcoat: 0.28,
        clearcoatRoughness: 0.4,
        envMapIntensity: 0.7,
      }),
      checker: new THREE.MeshStandardMaterial({
        map: checkerTexture(),
        roughness: 0.34,
        metalness: 0.02,
      }),
      checkerSquare: new THREE.MeshStandardMaterial({
        map: checkerTexture(4, 4),
        roughness: 0.34,
        metalness: 0.02,
      }),
      doorGlow: new THREE.MeshBasicMaterial({
        map: doorGlowTexture(),
        toneMapped: false,
      }),
      halo: new THREE.MeshBasicMaterial({
        map: haloCanvas,
        color: "#ffd796",
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      }),
      beamWarm: new THREE.MeshBasicMaterial({
        map: beamTexture("255 234 190"),
        color: "#ffe0ae",
        transparent: true,
        opacity: 0.09,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
      beamCool: new THREE.MeshBasicMaterial({
        map: beamTexture("180 240 255"),
        color: "#a8ecf5",
        transparent: true,
        opacity: 0.075,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
      ivory: accent("#e9dfcb", 0.42, 0.3),
      ceramic: new THREE.MeshPhysicalMaterial({
        color: "#e6dfcf",
        roughness: 0.5,
        metalness: 0.02,
        clearcoat: 0.18,
        clearcoatRoughness: 0.45,
        envMapIntensity: 0.24,
      }),
      tiles: new THREE.MeshPhysicalMaterial({
        map: tileCanvas,
        roughness: 0.64,
        metalness: 0.02,
        clearcoat: 0.1,
        clearcoatRoughness: 0.5,
        envMapIntensity: 0.2,
      }),
      water: new THREE.MeshPhysicalMaterial({
        map: water,
        color: "#e2f4f0",
        roughness: 0.55,
        metalness: 0,
        clearcoat: 0.1,
        clearcoatRoughness: 0.45,
        specularIntensity: 0.28,
        envMapIntensity: 0.08,
        emissive: "#031f2a",
        emissiveIntensity: 0.06,
      }),
      waterTexture: water,
      brass: new THREE.MeshStandardMaterial({
        color: "#e2b25e",
        metalness: 0.88,
        roughness: 0.24,
        envMapIntensity: 1.15,
      }),
      chrome: new THREE.MeshStandardMaterial({
        color: "#dde8f0",
        metalness: 0.94,
        roughness: 0.16,
        envMapIntensity: 1.25,
      }),
      white: new THREE.MeshPhysicalMaterial({
        color: "#ece6d8",
        roughness: 0.44,
        metalness: 0.02,
        clearcoat: 0.2,
        clearcoatRoughness: 0.42,
        envMapIntensity: 0.24,
      }),
      paper: new THREE.MeshStandardMaterial({
        color: "#f4eddc",
        roughness: 0.86,
        metalness: 0,
      }),
      paperShade: new THREE.MeshStandardMaterial({
        color: "#e6dcc6",
        roughness: 0.86,
        metalness: 0,
      }),
      walnut: new THREE.MeshPhysicalMaterial({
        map: woodCanvasTexture(
          { base: "#74472a", grain: "#452515", light: "#9c653c" },
          { repeat: 0.12, seed: 23 },
        ),
        roughness: 0.48,
        metalness: 0.03,
        clearcoat: 0.35,
        clearcoatRoughness: 0.3,
      }),
      oak: new THREE.MeshPhysicalMaterial({
        map: woodCanvasTexture(
          { base: "#c28b55", grain: "#8e5b30", light: "#dfb17b" },
          { repeat: 0.12, seed: 41 },
        ),
        roughness: 0.5,
        metalness: 0.02,
        clearcoat: 0.3,
        clearcoatRoughness: 0.35,
      }),
      coral: accent("#dd4337"),
      coralLight: accent("#ee836f", 0.4, 0.34),
      teal: accent("#238f89"),
      tealDeep: accent("#187074", 0.38, 0.42),
      mustard: accent("#e3ab2f"),
      navy: accent("#1f3d63"),
      sky: accent("#5ba6d8"),
      leaf: accent("#3e9e5c", 0.5, 0.2),
      leafDark: accent("#2b7a48", 0.55, 0.15),
      terracotta: new THREE.MeshStandardMaterial({
        color: "#c66a44",
        roughness: 0.7,
        metalness: 0.02,
      }),
      graphite: new THREE.MeshStandardMaterial({
        color: "#353b43",
        roughness: 0.52,
        metalness: 0.28,
      }),
      pink: accent("#f19a90", 0.45, 0.3),
      soil: new THREE.MeshStandardMaterial({
        color: "#4c3627",
        roughness: 0.92,
      }),
      ringStripe: new THREE.MeshPhysicalMaterial({
        map: stripeTexture(["#ef5b4c", "#fbf3df"], 8),
        roughness: 0.34,
        metalness: 0.02,
        clearcoat: 0.55,
        clearcoatRoughness: 0.26,
        envMapIntensity: 0.75,
      }),
      ball: new THREE.MeshPhysicalMaterial({
        map: beachBallTexture(),
        roughness: 0.3,
        metalness: 0.02,
        clearcoat: 0.6,
        clearcoatRoughness: 0.22,
        envMapIntensity: 0.8,
      }),
      clockFace: new THREE.MeshStandardMaterial({
        map: clockFaceTexture(),
        roughness: 0.42,
        metalness: 0.02,
      }),
      globe: new THREE.MeshPhysicalMaterial({
        map: globeTexture(),
        roughness: 0.3,
        metalness: 0.05,
        clearcoat: 0.45,
        clearcoatRoughness: 0.25,
        envMapIntensity: 0.7,
      }),
      dial: new THREE.MeshStandardMaterial({
        map: brassDialTexture(),
        roughness: 0.35,
        metalness: 0.08,
      }),
      glowWarm: new THREE.MeshBasicMaterial({
        color: "#ffd58c",
        toneMapped: false,
      }),
      glowCool: new THREE.MeshBasicMaterial({
        color: "#a9e4f5",
        toneMapped: false,
      }),
    },
  };
  return kit;
}

export function disposeKit(kit: ToyKit) {
  const seen = new Set<unknown>();
  const disposeMaterial = (material: THREE.Material) => {
    if (seen.has(material)) return;
    seen.add(material);
    const record = material as unknown as Record<string, unknown>;
    for (const value of Object.values(record)) {
      if (value instanceof THREE.Texture && !seen.has(value)) {
        seen.add(value);
        value.dispose();
      }
    }
    material.dispose();
  };
  for (const material of Object.values(kit.mats)) {
    if (material instanceof THREE.Material) disposeMaterial(material);
  }
}
