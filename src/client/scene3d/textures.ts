import * as THREE from "three";

function canvasTexture(size: number, paint: (context: CanvasRenderingContext2D, size: number) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d")!;
  paint(context, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

export function grassTexture(base = "#5e9a60", accent = "#7fba72") {
  return canvasTexture(256, (context, size) => {
    context.fillStyle = base;
    context.fillRect(0, 0, size, size);
    for (let index = 0; index < 1400; index++) {
      context.fillStyle = index % 3 === 0 ? accent : "rgb(255 255 255 / 0.05)";
      const x = Math.random() * size;
      const y = Math.random() * size;
      context.fillRect(x, y, 1, 2 + Math.random() * 3);
    }
    context.strokeStyle = "rgb(255 255 255 / 0.07)";
    context.lineWidth = 5;
    for (let x = -size; x < size * 2; x += 34) {
      context.beginPath();
      context.moveTo(x, 0);
      context.lineTo(x + size, size);
      context.stroke();
    }
  });
}

export function woodTexture(base = "#6b4326", grain = "#3d2315") {
  return canvasTexture(128, (context, size) => {
    context.fillStyle = base;
    context.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 8) {
      context.fillStyle = y % 16 === 0 ? grain : "rgb(255 255 255 / 0.05)";
      context.fillRect(0, y, size, 1 + (y % 3));
    }
    for (let index = 0; index < 16; index++) {
      context.fillStyle = "rgb(255 255 255 / 0.04)";
      context.fillRect(0, Math.random() * size, size, 1);
    }
  });
}

export function carpetTexture(base = "#2d211b", accent = "#5a3d2b") {
  return canvasTexture(96, (context, size) => {
    context.fillStyle = base;
    context.fillRect(0, 0, size, size);
    for (let index = 0; index < 1200; index++) {
      context.fillStyle = index % 7 === 0 ? accent : "rgb(255 255 255 / 0.035)";
      context.fillRect(Math.random() * size, Math.random() * size, 1, 1);
    }
  });
}

export function sandTexture(base = "#d9c08b", accent = "#c5a66f") {
  return canvasTexture(96, (context, size) => {
    context.fillStyle = base;
    context.fillRect(0, 0, size, size);
    for (let index = 0; index < 800; index++) {
      context.fillStyle = index % 8 === 0 ? accent : "rgb(80 60 30 / 0.08)";
      context.fillRect(Math.random() * size, Math.random() * size, 1, 1);
    }
  });
}

export function waterTexture(base = "#4c93aa") {
  return canvasTexture(128, (context, size) => {
    context.fillStyle = base;
    context.fillRect(0, 0, size, size);
    context.strokeStyle = "rgb(255 255 255 / 0.15)";
    context.lineWidth = 2;
    for (let y = 0; y < size; y += 14) {
      context.beginPath();
      context.moveTo(0, y);
      context.bezierCurveTo(size * 0.3, y - 4, size * 0.6, y + 4, size, y);
      context.stroke();
    }
  });
}

export function applyRepeat(texture: THREE.Texture, x: number, y = x) {
  texture.anisotropy = 8;
  texture.repeat.set(x, y);
  texture.needsUpdate = true;
  return texture;
}

function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexRgb(hex: string): [number, number, number] {
  const value = parseInt(hex.replace("#", ""), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function tileableNoise(period: number, random: () => number) {
  const cells = new Float32Array(period * period);
  for (let index = 0; index < cells.length; index++) cells[index] = random();
  return (u: number, v: number) => {
    const x = u * period;
    const y = v * period;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const i0 = ((x0 % period) + period) % period;
    const i1 = (i0 + 1) % period;
    const j0 = ((y0 % period) + period) % period;
    const j1 = (j0 + 1) % period;
    const top = cells[j0 * period + i0] * (1 - sx) + cells[j0 * period + i1] * sx;
    const bottom = cells[j1 * period + i0] * (1 - sx) + cells[j1 * period + i1] * sx;
    return top * (1 - sy) + bottom * sy;
  };
}

function dataTexture(data: Uint8Array, size: number, srgb: boolean) {
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export interface FeltPalette {
  base: string;
  accent: string;
  dark: string;
  light: string;
}

export interface FeltMaps {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

// Tileable wool-felt: low-frequency mottling plus hundreds of short curved
// fibres baked into a height field, then split into albedo, normal and roughness.
export function feltTextures(
  palette: FeltPalette,
  options: { size?: number; seed?: number; roughness?: number; normalScale?: number } = {},
): FeltMaps {
  const size = options.size ?? 512;
  const random = seededRandom(options.seed ?? 101);
  const height = new Float32Array(size * size);
  const octaves: [number, number][] = [
    [3, 0.3],
    [9, 0.22],
    [27, 0.16],
    [81, 0.12],
  ];
  for (const [period, amplitude] of octaves) {
    const noise = tileableNoise(period, random);
    for (let y = 0; y < size; y++) {
      const v = y / size;
      for (let x = 0; x < size; x++) {
        height[y * size + x] += noise(x / size, v) * amplitude;
      }
    }
  }
  const lowFrequency = 0.3;
  const fibers = Math.round(size * 16);
  const wrap = (value: number) => ((value % size) + size) % size;
  for (let index = 0; index < fibers; index++) {
    let x = random() * size;
    let y = random() * size;
    const diagonal = random() < 0.5 ? Math.PI / 4 : -Math.PI / 4;
    const angle = diagonal + (random() - 0.5) * Math.PI * 1.4;
    const steps = 4 + Math.floor(random() * 10);
    const strength = 0.08 + random() * 0.14;
    for (let step = 0; step < steps; step++) {
      const px = Math.round(wrap(x));
      const py = Math.round(wrap(y));
      height[py * size + px] += strength * (1 - Math.abs(step / steps - 0.5));
      x += Math.cos(angle) * 0.8;
      y += Math.sin(angle) * 0.8;
    }
  }
  let min = Infinity;
  let max = -Infinity;
  for (let index = 0; index < height.length; index++) {
    if (height[index] < min) min = height[index];
    if (height[index] > max) max = height[index];
  }
  const span = max - min || 1;
  for (let index = 0; index < height.length; index++) {
    height[index] = (height[index] - min) / span;
  }

  const base = hexRgb(palette.base);
  const accent = hexRgb(palette.accent);
  const dark = hexRgb(palette.dark);
  const light = hexRgb(palette.light);
  const albedo = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  const rough = new Uint8Array(size * size * 4);
  const meanRough = options.roughness ?? 0.92;
  const normalScale = options.normalScale ?? 2.6;
  const sample = (x: number, y: number) =>
    height[wrap(y) * size + wrap(x)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const index = y * size + x;
      const h = height[index];
      const low = lowFrequency;
      for (let channel = 0; channel < 3; channel++) {
        const tinted =
          base[channel] +
          (accent[channel] - base[channel]) * (0.25 + low * 0.5);
        const tone = (h - 0.5) * 1.5;
        const rgb =
          tinted +
          (tone > 0
            ? (light[channel] - tinted) * tone
            : (dark[channel] - tinted) * -tone);
        albedo[index * 4 + channel] = Math.max(0, Math.min(255, Math.round(rgb)));
      }
      albedo[index * 4 + 3] = 255;
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * normalScale;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * normalScale;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      normal[index * 4] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      normal[index * 4 + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      normal[index * 4 + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      normal[index * 4 + 3] = 255;
      const value = Math.max(
        0,
        Math.min(1, meanRough + (0.5 - h) * 0.16),
      );
      const encoded = Math.round(value * 255);
      rough[index * 4] = encoded;
      rough[index * 4 + 1] = encoded;
      rough[index * 4 + 2] = encoded;
      rough[index * 4 + 3] = 255;
    }
  }
  return {
    map: dataTexture(albedo, size, true),
    normalMap: dataTexture(normal, size, false),
    roughnessMap: dataTexture(rough, size, false),
  };
}

// Swirled marble / resin for playing pieces; continuous around the U seam.
export function marbleTexture(
  palette: { base: string; light: string; vein: string },
  options: { size?: number; seed?: number; bands?: number } = {},
): THREE.DataTexture {
  const size = options.size ?? 256;
  const random = seededRandom(options.seed ?? 7);
  const warpNoise = tileableNoise(6, random);
  const bodyNoise = tileableNoise(4, random);
  const fineNoise = tileableNoise(18, random);
  const base = hexRgb(palette.base);
  const light = hexRgb(palette.light);
  const vein = hexRgb(palette.vein);
  const bands = options.bands ?? 1.6;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const theta = (x / size) * Math.PI * 2;
      const cx = Math.cos(theta) * 0.22 + 0.5;
      const warp = warpNoise(cx, v * 0.7 + 0.1) * 1.5 + fineNoise(cx, v) * 0.22;
      const phase = (v * bands + warp) * Math.PI * 2;
      const crest = 1 - Math.abs(Math.sin(phase));
      const veinAmount = Math.pow(crest, 14);
      const body = Math.max(
        0,
        Math.min(1, (bodyNoise(cx + 0.2, v * 0.6 + 0.3) - 0.28) * 1.5),
      );
      const index = (y * size + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const mixBase = base[channel] + (light[channel] - base[channel]) * body;
        const rgb = mixBase + (vein[channel] - mixBase) * veinAmount * 0.62;
        data[index + channel] = Math.max(0, Math.min(255, Math.round(rgb)));
      }
      data[index + 3] = 255;
    }
  }
  return dataTexture(data, size, true);
}
