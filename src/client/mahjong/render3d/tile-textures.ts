import * as THREE from "three";

/**
 * 3D 牌面：只服务立体牌桌，保持与 Demo 一致的象牙牌面、青玉牌背和较大的花色。
 * 2D 牌桌仍使用 tile-face.ts 的 SVG 单一来源。
 */

const WIDTH = 52;
const HEIGHT = 74;
const SCALE = 8;
const SERIF = '"Songti SC", "STSong", "Noto Serif CJK SC", serif';

const RANKS = ["一", "二", "三", "四", "五", "六", "七", "八", "九"];
const HONORS = ["東", "南", "西", "北", "白", "發", "中"];
const INK = "#2b2a25";
const RED = "#a8342e";
const BLUE = "#24598c";
const GREEN = "#2c6a4e";

const cache = new Map<string, THREE.CanvasTexture>();

const suitOf = (tile: number) => Math.floor(Math.floor(tile / 4) / 9);
const rankOf = (tile: number) => (Math.floor(tile / 4) % 9) + 1;
const honorOf = (tile: number) => Math.floor(tile / 4) - 27;

function roundRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
}

function drawMan(context: CanvasRenderingContext2D, rank: number) {
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = INK;
  context.font = `900 26px ${SERIF}`;
  context.fillText(RANKS[rank - 1], WIDTH / 2, 24);
  context.fillStyle = RED;
  context.font = `900 29px ${SERIF}`;
  context.fillText("萬", WIDTH / 2, 52);
  context.strokeStyle = "rgb(168 52 46 / 0.32)";
  context.lineWidth = 0.8;
  context.beginPath();
  context.moveTo(15, 66);
  context.lineTo(WIDTH - 15, 66);
  context.stroke();
}

function drawPin(context: CanvasRenderingContext2D, rank: number) {
  const layouts: Record<number, number[][]> = {
    1: [[26, 33]],
    2: [[26, 22], [26, 46]],
    3: [[17, 20], [35, 33], [17, 46]],
    4: [[17, 22], [35, 22], [17, 46], [35, 46]],
    5: [[17, 20], [35, 20], [26, 33], [17, 46], [35, 46]],
    6: [[17, 18], [35, 18], [17, 33], [35, 33], [17, 48], [35, 48]],
    7: [[26, 15], [17, 27], [35, 27], [17, 43], [35, 43], [17, 57], [35, 57]],
    8: [[20, 15], [32, 15], [20, 29], [32, 29], [20, 44], [32, 44], [20, 58], [32, 58]],
    9: [[15, 17], [26, 17], [37, 17], [15, 32], [26, 32], [37, 32], [15, 48], [26, 48], [37, 48]],
  };
  const points = layouts[rank] ?? layouts[1];
  const radius = rank >= 5 ? 4.2 : 4.9;
  points.forEach(([x, y], index) => {
    const colors = index % 2 === 0 ? [BLUE, "#4f87b8"] : [GREEN, "#529072"];
    const gradient = context.createRadialGradient(
      x - radius * 0.35,
      y - radius * 0.35,
      radius * 0.2,
      x,
      y,
      radius,
    );
    gradient.addColorStop(0, colors[1]);
    gradient.addColorStop(1, colors[0]);
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.fillStyle = gradient;
    context.fill();
    context.strokeStyle = "rgb(24 44 34 / 0.5)";
    context.lineWidth = 0.9;
    context.stroke();
    context.beginPath();
    context.arc(x, y, radius * 0.6, 0, Math.PI * 2);
    context.strokeStyle = "rgb(255 255 255 / 0.6)";
    context.lineWidth = 1;
    context.stroke();
    context.beginPath();
    context.arc(x, y, radius * 0.22, 0, Math.PI * 2);
    context.fillStyle = "rgb(255 255 255 / 0.82)";
    context.fill();
  });
  if (rank >= 5) {
    const center = points[Math.floor(points.length / 2)];
    context.beginPath();
    context.arc(center[0], center[1], radius * 0.34, 0, Math.PI * 2);
    context.fillStyle = RED;
    context.fill();
  }
}

function drawBamboo(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  height: number,
  red: boolean,
  variant: number,
) {
  const width = red ? 5.6 : 5;
  const palettes = red
    ? [["#8f2c2c", "#ca5a4d", "#e79a83"]]
    : [
        ["#225f44", "#3f8d67", "#87c7a3"],
        ["#2a6b4e", "#4a9a70", "#a3d5b6"],
        ["#1f5a42", "#3c8360", "#78b996"],
      ];
  const [dark, mid, light] = palettes[variant % palettes.length];
  const left = x - width / 2;
  const top = y - height / 2;
  const gradient = context.createLinearGradient(left, y, left + width, y);
  gradient.addColorStop(0, dark);
  gradient.addColorStop(0.32, light);
  gradient.addColorStop(0.62, mid);
  gradient.addColorStop(1, dark);
  roundRect(context, left, top, width, height, width / 2);
  context.fillStyle = gradient;
  context.fill();
  context.strokeStyle = "rgb(18 48 34 / 0.42)";
  context.lineWidth = 0.55;
  context.stroke();
  context.strokeStyle = "rgb(14 40 28 / 0.5)";
  context.lineWidth = 0.75;
  for (const ratio of [0.3, 0.7]) {
    const nodeY = top + height * ratio;
    context.beginPath();
    context.moveTo(left + 0.2, nodeY);
    context.lineTo(left + width - 0.2, nodeY);
    context.stroke();
  }
  context.strokeStyle = "rgb(255 255 255 / 0.46)";
  context.lineWidth = 0.9;
  roundRect(context, left + 1.1, top + 1.4, width - 2.2, height - 2.8, width / 2);
  context.stroke();
}

function drawBird(context: CanvasRenderingContext2D) {
  context.save();
  context.translate(WIDTH / 2, 38);
  context.lineCap = "round";
  context.strokeStyle = "#6f9f74";
  context.lineWidth = 1.6;
  context.beginPath();
  context.moveTo(-18, 18);
  context.quadraticCurveTo(-2, 21, 17, 15);
  context.stroke();
  context.fillStyle = "#2f7a58";
  for (const [index, angle] of [[-0.28, -4], [-0.15, 0], [-0.02, 4]] as const) {
    context.save();
    context.translate(-8, 8);
    context.rotate(angle + index * 0.05);
    context.beginPath();
    context.ellipse(-7, 1, 9, 3.2, 0.1, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }
  const body = context.createLinearGradient(-8, -6, 6, 12);
  body.addColorStop(0, "#8ecba4");
  body.addColorStop(0.55, "#4f9d74");
  body.addColorStop(1, "#2f7455");
  context.fillStyle = body;
  context.beginPath();
  context.ellipse(-1, 3, 10, 12, -0.32, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.ellipse(4, -7, 8, 8, -0.3, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#2d6f51";
  context.beginPath();
  context.ellipse(-4, 4, 6.2, 8.6, -0.55, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#265f45";
  context.beginPath();
  context.arc(7, -11, 4.2, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#f6f3e5";
  context.beginPath();
  context.arc(8.2, -12, 1.7, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#1f2a24";
  context.beginPath();
  context.arc(8.6, -12, 0.95, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#b23a32";
  context.beginPath();
  context.moveTo(10.4, -12.4);
  context.lineTo(16.2, -10.2);
  context.lineTo(10.2, -8.8);
  context.closePath();
  context.fill();
  context.fillStyle = "#d7ead9";
  context.beginPath();
  context.ellipse(1, 8, 4.6, 5.2, -0.2, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "#8a5a32";
  context.lineWidth = 1.1;
  context.beginPath();
  context.moveTo(-2, 14);
  context.lineTo(-3, 18);
  context.moveTo(3, 14);
  context.lineTo(4, 18);
  context.stroke();
  context.restore();
}

function drawSou(context: CanvasRenderingContext2D, rank: number) {
  if (rank === 1) {
    drawBird(context);
    return;
  }
  const layouts: Record<number, { points: number[][]; height: number }> = {
    2: { points: [[17, 47], [35, 47], [26, 21]], height: 15 },
    3: { points: [[17, 22], [35, 22], [17, 50], [35, 50]], height: 15 },
    4: { points: [[17, 21], [35, 21], [26, 36], [17, 51], [35, 51]], height: 14 },
    5: { points: [[14, 22], [26, 22], [38, 22], [14, 50], [26, 50], [38, 50]], height: 13 },
    6: { points: [[16, 20], [26, 20], [36, 20], [11, 50], [20, 50], [29, 50], [38, 50]], height: 13 },
    7: { points: [[11, 20], [20, 20], [29, 20], [38, 20], [11, 50], [20, 50], [29, 50], [38, 50]], height: 13 },
    8: { points: [[16, 18], [26, 18], [36, 18], [16, 36], [26, 36], [36, 36], [16, 54], [26, 54], [36, 54]], height: 12 },
    9: { points: [[16, 18], [26, 18], [36, 18], [16, 36], [26, 36], [36, 36], [16, 54], [26, 54], [36, 54]], height: 12 },
  };
  const layout = layouts[rank] ?? layouts[2];
  const redIndex = rank === 5 ? 2 : -1;
  layout.points.forEach(([x, y], index) => {
    drawBamboo(context, x, y, layout.height, index === redIndex, index);
  });
}

function drawHonor(context: CanvasRenderingContext2D, honor: number) {
  context.textAlign = "center";
  context.textBaseline = "middle";
  if (honor === 4) {
    roundRect(context, 13, 17, WIDTH - 26, 40, 3);
    context.strokeStyle = "rgb(36 89 140 / 0.62)";
    context.lineWidth = 2.2;
    context.stroke();
    roundRect(context, 16, 20, WIDTH - 32, 34, 2);
    context.strokeStyle = "rgb(36 89 140 / 0.24)";
    context.lineWidth = 1;
    context.stroke();
    return;
  }
  context.fillStyle = honor === 6 ? RED : honor === 5 ? GREEN : INK;
  context.font = `900 ${honor === 5 || honor === 6 ? 34 : 32}px ${SERIF}`;
  context.fillText(HONORS[honor], WIDTH / 2, 37);
  if (honor < 4) {
    context.strokeStyle = "rgb(43 42 37 / 0.3)";
    context.lineWidth = 0.9;
    context.beginPath();
    context.moveTo(16, 61);
    context.lineTo(WIDTH - 16, 61);
    context.stroke();
  }
}

function drawFace(
  context: CanvasRenderingContext2D,
  tile: number,
  transparent: boolean,
) {
  context.fillStyle = transparent ? "#e8f6ff" : "#fffdf5";
  context.fillRect(0, 0, WIDTH, HEIGHT);
  const gradient = context.createLinearGradient(0, 0, WIDTH * 0.6, HEIGHT);
  gradient.addColorStop(0, "rgb(255 255 255 / 0.35)");
  gradient.addColorStop(1, "rgb(255 255 255 / 0)");
  context.fillStyle = gradient;
  roundRect(context, 0, 0, WIDTH, HEIGHT, 5);
  context.fill();
  roundRect(context, 2.4, 2.4, WIDTH - 4.8, HEIGHT - 4.8, 4);
  context.strokeStyle = "rgb(146 119 74 / 0.22)";
  context.lineWidth = 0.9;
  context.stroke();
  const suit = suitOf(tile);
  const rank = rankOf(tile);
  if (suit === 0) drawMan(context, rank);
  else if (suit === 1) drawPin(context, rank);
  else if (suit === 2) drawSou(context, rank);
  else drawHonor(context, honorOf(tile));
  if (transparent) {
    roundRect(context, 2, 2, WIDTH - 4, HEIGHT - 4, 5);
    context.strokeStyle = "rgb(36 89 140 / 0.72)";
    context.lineWidth = 1.8;
    context.stroke();
  }
}

function drawBack(context: CanvasRenderingContext2D) {
  const gradient = context.createLinearGradient(0, 0, WIDTH * 0.7, HEIGHT);
  gradient.addColorStop(0, "#3c7f68");
  gradient.addColorStop(0.55, "#2b6a55");
  gradient.addColorStop(1, "#1f5343");
  context.fillStyle = gradient;
  context.fillRect(0, 0, WIDTH, HEIGHT);
  roundRect(context, 4, 4, WIDTH - 8, HEIGHT - 8, 4);
  context.strokeStyle = "rgb(190 226 208 / 0.28)";
  context.lineWidth = 1.1;
  context.stroke();
  roundRect(context, 8, 8, WIDTH - 16, HEIGHT - 16, 3);
  context.strokeStyle = "rgb(12 48 37 / 0.3)";
  context.lineWidth = 0.8;
  context.stroke();
  context.strokeStyle = "rgb(255 255 255 / 0.1)";
  context.lineWidth = 0.9;
  for (let index = 0; index < 3; index++) {
    const y = 30 + index * 8;
    context.beginPath();
    context.moveTo(16, y);
    context.quadraticCurveTo(26, y - 3, 36, y);
    context.stroke();
  }
}

export function tileTexture(
  tile: number,
  transparent = false,
): THREE.CanvasTexture {
  const key = `${tile}:${transparent ? 1 : 0}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * SCALE;
  canvas.height = HEIGHT * SCALE;
  const context = canvas.getContext("2d");
  if (context) {
    context.scale(SCALE, SCALE);
    if (tile < 0) drawBack(context);
    else drawFace(context, tile, transparent);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  cache.set(key, texture);
  return texture;
}
