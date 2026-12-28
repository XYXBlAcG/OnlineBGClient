// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import {
  Color,
  MOUSE,
  Vector3,
  type Vector2,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { Pool3DPreview } from "../src/client/dev/Pool3DPreview";
import {
  PoolScene3D,
  type PoolSceneStatus,
} from "../src/client/pool/render3d/PoolScene3D";
import { sceneSize } from "../src/client/scene3d/host";
import { PoolRules } from "../src/domain/pool/rules";
import { POOL_STRIKE_MS, type PoolShot } from "../src/domain/pool/types";

const view = new PoolRules(() => 0.42).create(2, false, {
  pool: { mode: "eight-ball", shotSeconds: 60, assist: true },
}).view;

const context = {
  fillStyle: "",
  fillRect() {},
  beginPath() {},
  arc() {},
  fill() {},
  font: "",
  textAlign: "",
  textBaseline: "",
  fillText() {},
  clearRect() {},
  moveTo() {},
  lineTo() {},
  bezierCurveTo() {},
  stroke() {},
  strokeRect() {},
  createLinearGradient() { return { addColorStop() {} }; },
  createRadialGradient() { return { addColorStop() {} }; },
};

function createHost(width: number, height: number) {
  const host = document.createElement("div");
  Object.defineProperty(host, "clientWidth", {
    value: width,
    configurable: true,
  });
  Object.defineProperty(host, "clientHeight", {
    value: height,
    configurable: true,
  });
  document.body.append(host);
  return host;
}

function createRenderer() {
  const canvas = document.createElement("canvas");
  canvas.getBoundingClientRect = () =>
    ({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      width: 800,
      height: 600,
      right: 800,
      bottom: 600,
      toJSON: () => ({}),
    }) as DOMRect;
  const sizes: [number, number][] = [];
  let renders = 0;
  let target: WebGLRenderTarget | null = null;
  const targets: (WebGLRenderTarget | null)[] = [];
  const clearColor = new Color();
  let clearAlpha = 0;
  const renderer = {
    domElement: canvas,
    shadowMap: { enabled: false, type: 0 },
    outputColorSpace: "",
    info: { render: { calls: 0, triangles: 0 } },
    capabilities: { isWebGL2: true },
    setPixelRatio() {},
    getPixelRatio: () => 1,
    getRenderTarget: () => target,
    setRenderTarget(value: WebGLRenderTarget | null) {
      target = value;
      targets.push(value);
    },
    getClearColor: (value: Color) => value.copy(clearColor),
    getClearAlpha: () => clearAlpha,
    setClearColor(value: Color, alpha = clearAlpha) {
      clearColor.set(value);
      clearAlpha = alpha;
    },
    clear() {},
    setSize(width: number, height: number) {
      sizes.push([width, height]);
    },
    getDrawingBufferSize(value: Vector2) {
      return value.set(800, 600);
    },
    render() {
      renders += 1;
    },
    dispose() {},
    getContext: () => null,
  } as unknown as WebGLRenderer;
  return { renderer, sizes, targets, renders: () => renders };
}

function stubFrames() {
  const callbacks: FrameRequestCallback[] = [];
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callbacks.push(callback);
    return callbacks.length;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  return callbacks;
}

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => context as never,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

it("renders the 3D preview with visible loading and debug states", () => {
  const html = renderToStaticMarkup(<Pool3DPreview />);
  expect(html).toContain("台球 3D 原型");
  expect(html).toContain("正在准备 3D 桌面");
  expect(html).toContain("2D 版本");
  expect(html).not.toContain("3D 调试信息");
  const debug = renderToStaticMarkup(<Pool3DPreview debug />);
  expect(debug).toContain("3D 调试信息");
  expect(debug).toContain("最近 resize");
});

it("keeps the 3D preview inside the viewport and loads its styles", () => {
  const css = readFileSync("src/client/pool/pool.css", "utf8");
  const preview =
    css.match(/\.app-shell\.pool-preview\s*\{([^}]*)\}/)?.[1] ?? "";
  expect(preview).toContain("box-sizing: border-box");
  expect(preview).toContain("height: 100dvh");
  expect(preview).toContain("min-height: 0");
  expect(preview).toContain("overflow: hidden");
  const host = css.match(/\.pool-preview-3d\s*\{([^}]*)\}/)?.[1] ?? "";
  expect(host).toContain("position: relative");
  expect(host).toContain("flex: 1");
  expect(host).toContain("min-height: 0");
  const canvas = css.match(/\.pool-preview-3d canvas\s*\{([^}]*)\}/)?.[1] ?? "";
  expect(canvas).toContain("position: absolute");
  expect(canvas).toContain("inset: 0");
  expect(canvas).toContain("width: 100%");
  expect(canvas).toContain("height: 100%");
  expect(readFileSync("src/client/dev/Pool3DPreview.tsx", "utf8")).toContain(
    'import "../pool/pool.css"',
  );
});

it("only accepts a positive host size", () => {
  expect(sceneSize(0, 0)).toBeNull();
  expect(sceneSize(-1, 10)).toBeNull();
  expect(sceneSize(Number.NaN, 600)).toBeNull();
  expect(sceneSize(800, 600)).toEqual({ width: 800, height: 600 });
});

it("reports a visible error when the renderer cannot start", () => {
  const host = createHost(0, 0);
  const statuses: PoolSceneStatus[] = [];
  const scene = new PoolScene3D(host, view, {
    rendererFactory: () => {
      throw new Error("WebGL 不可用");
    },
    onStatus: (status) => statuses.push(status),
  });
  expect(statuses.at(-1)).toEqual({
    phase: "error",
    message: "WebGL 不可用",
  });
  expect(host.querySelector("canvas")).toBeNull();
  scene.destroy();
});

it("waits for a valid host size and then renders the first frame", () => {
  const frames = stubFrames();
  const host = createHost(0, 0);
  const statuses: PoolSceneStatus[] = [];
  const fake = createRenderer();
  const scene = new PoolScene3D(host, view, {
    rendererFactory: () => fake.renderer,
    onStatus: (status) => statuses.push(status),
  });
  expect(statuses.at(-1)?.phase).toBe("loading");
  expect(fake.sizes).toEqual([]);
  Object.defineProperty(host, "clientWidth", {
    value: 800,
    configurable: true,
  });
  Object.defineProperty(host, "clientHeight", {
    value: 600,
    configurable: true,
  });
  frames[0](0);
  expect(fake.sizes.at(-1)).toEqual([800, 600]);
  expect(fake.renders()).toBeGreaterThan(0);
  expect(statuses.at(-1)?.phase).toBe("ready");
  expect(scene.metrics()).toMatchObject({
    phase: "ready",
    width: 800,
    height: 600,
  });
  scene.destroy();
});

it("renders immediately when the host already has a size", () => {
  stubFrames();
  const host = createHost(1024, 768);
  const fake = createRenderer();
  const scene = new PoolScene3D(host, view, {
    rendererFactory: () => fake.renderer,
  });
  expect(fake.sizes[0]).toEqual([1024, 768]);
  expect(fake.renders()).toBeGreaterThan(1);
  expect(fake.targets.some((target) => target !== null)).toBe(true);
  expect(fake.renderer.getRenderTarget()).toBeNull();
  scene.setCursor("not-allowed");
  expect(fake.renderer.domElement.style.cursor).toBe("not-allowed");
  scene.setCursor("grab");
  expect(fake.renderer.domElement.style.cursor).toBe("grab");
  scene.destroy();
  expect(host.querySelector("canvas")).toBeNull();
});

it("maps the pointer to the table plane", () => {
  stubFrames();
  const host = createHost(800, 600);
  const fake = createRenderer();
  const scene = new PoolScene3D(host, view, {
    rendererFactory: () => fake.renderer,
  });
  const point = scene.pointAt(400, 300);
  expect(point).not.toBeNull();
  expect(Math.abs(point!.x)).toBeLessThan(0.02);
  expect(Math.abs(point!.y)).toBeLessThan(0.05);
  scene.destroy();
});

it("plays the recorded shot and reports its end", () => {
  const frames = stubFrames();
  const host = createHost(800, 600);
  const fake = createRenderer();
  let ended = 0;
  let pocketed = 0;
  let impacted = 0;
  const scene = new PoolScene3D(host, view, {
    rendererFactory: () => fake.renderer,
    onShotEnd: () => {
      ended += 1;
    },
    onPocket: () => {
      pocketed += 1;
    },
    onImpact: () => {
      impacted += 1;
    },
  });
  const shot: PoolShot = {
    actor: 0,
    aim: 0,
    power: 0.5,
    spin: { x: 0, y: 0 },
    cueBefore: { x: -0.5, y: 0 },
    impacts: [{ t: 120, kind: "ball", intensity: 0.6 }],
    frames: [
      {
        t: 0,
        balls: [
          { id: 0, x: -0.5, y: 0 },
          { id: 1, x: 0, y: 0 },
        ],
      },
      {
        t: 1000,
        balls: [
          { id: 0, x: -0.4, y: 0 },
          { id: 1, x: 0.1, y: 0 },
        ],
      },
    ],
    pocketed: [{ id: 1, t: 500 }],
    firstHit: 1,
    railAfterContact: false,
    cuePocketed: false,
    finalBalls: [
      { id: 0, x: -0.4, y: 0, pocketed: false },
      { id: 1, x: 0.1, y: 0, pocketed: true },
    ],
  };
  const now = vi.spyOn(performance, "now").mockReturnValue(1000);
  scene.playShot(shot, 1);
  now.mockReturnValue(2000);
  frames[0](2000);
  expect(pocketed).toBe(1);
  expect(impacted).toBe(1);
  expect(ended).toBe(1);
  scene.destroy();
});

it("shows the cue strike during lead-in and reports the hit when the frames start", () => {
  const frames = stubFrames();
  const host = createHost(800, 600);
  const fake = createRenderer();
  vi.spyOn(performance, "now").mockReturnValue(2000);
  const strikes: number[] = [];
  const scene = new PoolScene3D(host, view, {
    rendererFactory: () => fake.renderer,
    onCueStrike: (power) => strikes.push(power),
  });
  const shot: PoolShot = {
    actor: 0,
    aim: 0,
    power: 0.5,
    spin: { x: 0, y: 0 },
    cueBefore: { x: -0.5, y: 0 },
    frames: [
      { t: 0, balls: [{ id: 0, x: -0.5, y: 0 }] },
      { t: 800, balls: [{ id: 0, x: -0.2, y: 0 }] },
    ],
    impacts: [],
    pocketed: [],
    firstHit: null,
    railAfterContact: false,
    cuePocketed: false,
    finalBalls: [{ id: 0, x: -0.2, y: 0, pocketed: false }],
  };
  const internals = scene as unknown as {
    cue: import("three").Group;
    playing: unknown;
  };
  try {
    const startedAt = 2000 + POOL_STRIKE_MS;
    scene.playShot(shot, 3, startedAt, POOL_STRIKE_MS);
    expect(internals.cue.visible).toBe(true);
    frames[0](2000);
    expect(internals.cue.visible).toBe(true);
    expect(strikes).toEqual([]);
    frames[0](startedAt - 25);
    expect(strikes).toEqual([]);
    frames[0](startedAt);
    expect(strikes).toEqual([0.5]);
    expect(internals.cue.visible).toBe(false);
    expect(internals.playing).not.toBeNull();
  } finally {
    scene.destroy();
  }
});

it("drops a pocketed ball down the well without shrinking it", () => {
  const frames = stubFrames();
  const host = createHost(800, 600);
  const fake = createRenderer();
  vi.spyOn(performance, "now").mockReturnValue(2000);
  const scene = new PoolScene3D(host, view, {
    rendererFactory: () => fake.renderer,
  });
  const shot: PoolShot = {
    actor: 0,
    aim: 0,
    power: 0.5,
    spin: { x: 0, y: 0 },
    cueBefore: { x: -0.5, y: 0 },
    frames: [
      {
        t: 0,
        balls: [
          { id: 0, x: -0.5, y: 0 },
          { id: 1, x: 0, y: 0.4 },
        ],
      },
      {
        t: 2000,
        balls: [
          { id: 0, x: -0.3, y: 0 },
          { id: 1, x: 0.05, y: 0.5 },
        ],
      },
    ],
    impacts: [],
    pocketed: [{ id: 1, t: 100 }],
    firstHit: 1,
    railAfterContact: false,
    cuePocketed: false,
    finalBalls: [
      { id: 0, x: -0.3, y: 0, pocketed: false },
      { id: 1, x: 0, y: -0.56, pocketed: true },
    ],
  };
  const internals = scene as unknown as {
    balls: Map<number, import("three").Mesh>;
    drops: Map<number, unknown>;
  };
  try {
    scene.playShot(shot, 7, 2000, 0);
    frames[0](2000);
    expect(internals.drops.size).toBe(0);
    frames[0](2100);
    expect(internals.drops.has(1)).toBe(true);
    const ball = internals.balls.get(1)!;
    frames[0](2200);
    expect(ball.visible).toBe(true);
    expect(ball.scale.x).toBe(1);
    expect(ball.position.y).toBeLessThan(0.031);
    expect(ball.position.y).toBeGreaterThan(-0.058);
    expect(ball.position.z).toBeCloseTo(0.56, 1);
    frames[0](2400);
    expect(ball.visible).toBe(false);
    expect(ball.scale.x).toBe(1);
    expect(internals.drops.has(1)).toBe(false);
  } finally {
    scene.destroy();
  }
});

it("builds the larger party table with its special balls in 3D", () => {
  stubFrames();
  const partyView = new PoolRules(() => 0.42).create(3, false, {
    pool: { mode: "party", shotSeconds: 60, assist: true },
  }).view;
  const host = createHost(1024, 768);
  const fake = createRenderer();
  const scene = new PoolScene3D(host, partyView, {
    rendererFactory: () => fake.renderer,
  });
  const metrics = scene.metrics();
  expect(metrics.phase).toBe("ready");
  expect(metrics.balls).toBe(12);
  expect(metrics.camera.z).toBeGreaterThan(2);
  scene.destroy();
});

it("reports WebGL context loss and disposes the canvas and render resources", () => {
  const frames = stubFrames();
  const host = createHost(800, 600);
  const fake = createRenderer();
  const dispose = vi.spyOn(fake.renderer, "dispose");
  const statuses: PoolSceneStatus[] = [];
  const scene = new PoolScene3D(host, view, {
    rendererFactory: () => fake.renderer,
    onStatus: (status) => statuses.push(status),
  });
  expect(statuses.at(-1)?.phase).toBe("ready");
  const canvas = fake.renderer.domElement;
  const event = new Event("webglcontextlost", { cancelable: true });
  canvas.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
  expect(statuses.at(-1)).toEqual({ phase: "error", message: "WebGL 上下文丢失" });
  expect(host.querySelector("canvas")).toBeNull();
  expect(dispose).toHaveBeenCalledOnce();
  const renders = fake.renders();
  frames[0](0);
  expect(fake.renders()).toBe(renders);
  scene.destroy();
  expect(dispose).toHaveBeenCalledOnce();
});

it("uses the nearest visible sphere when balls overlap in the camera", () => {
  const host = createHost(800, 600);
  stubFrames();
  const { renderer } = createRenderer();
  const scene = new PoolScene3D(host, view, { rendererFactory: () => renderer });
  try {
    const { camera, balls } = scene as unknown as {
      camera: import("three").PerspectiveCamera;
      balls: Map<number, import("three").Mesh>;
    };
    camera.position.set(0, 4, 7);
    camera.lookAt(0, 0, 0);
    const front = balls.get(2)!;
    const back = balls.get(1)!;
    for (const mesh of balls.values()) mesh.visible = false;
    back.visible = front.visible = true;
    back.position.set(0, 0, 0);
    front.position.copy(camera.position).multiplyScalar(0.25);
    const { width, height } = renderer.domElement.getBoundingClientRect();
    expect(scene.ballAt(width / 2, height / 2)).toBe(2);
    front.visible = false;
    expect(scene.ballAt(width / 2, height / 2)).toBe(1);
  } finally {
    scene.destroy();
  }
});

it("frames the aim view close to the table while keeping all six pockets visible", () => {
  stubFrames();
  const cases = [
    { width: 1256, height: 540, overlayHud: false },
    { width: 1024, height: 768, overlayHud: false },
    { width: 844, height: 390, overlayHud: true },
    { width: 390, height: 844, overlayHud: true },
  ];
  for (const item of cases) {
    const host = createHost(item.width, item.height);
    const fake = createRenderer();
    const scene = new PoolScene3D(host, view, {
      rendererFactory: () => fake.renderer,
      overlayHud: item.overlayHud,
    });
    try {
      const { camera, layout } = scene as unknown as {
        camera: import("three").PerspectiveCamera;
        layout: { pockets: { x: number; y: number }[] };
      };
      camera.updateMatrixWorld();
      const pockets = layout.pockets.map((pocket) =>
        new Vector3(pocket.x, 0.02, pocket.y).project(camera),
      );
      const xs = pockets.map((point) => (point.x + 1) / 2);
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.8);
      for (const point of pockets) {
        expect(Math.abs(point.x)).toBeLessThanOrEqual(0.9);
        expect(point.y).toBeLessThanOrEqual(0.8);
        expect(point.y).toBeGreaterThanOrEqual(-0.8);
      }
      if (item.overlayHud && item.height < 600) {
        const bottom = Math.max(
          ...pockets.map((point) => ((1 - point.y) / 2) * item.height),
        );
        expect(item.height - bottom).toBeGreaterThanOrEqual(72);
      }
    } finally {
      scene.destroy();
    }
  }
});

it("keeps orbit input, user framing, and camera reset coherent with the tighter view", () => {
  stubFrames();
  const host = createHost(844, 390);
  const fake = createRenderer();
  const scene = new PoolScene3D(host, view, {
    rendererFactory: () => fake.renderer,
  });
  try {
    const internals = scene as unknown as {
      camera: import("three").PerspectiveCamera;
      controls: { mouseButtons: { LEFT: unknown; RIGHT: unknown } };
      userOrbited: boolean;
    };
    const home = scene.metrics().camera;
    scene.setOverlayHud(true);
    expect(scene.metrics().camera.z).toBeGreaterThanOrEqual(home.z);
    scene.setInputMode("orbit");
    expect(internals.controls.mouseButtons.LEFT).toBe(MOUSE.ROTATE);
    scene.setInputMode("aim");
    expect(internals.controls.mouseButtons.LEFT).toBeNull();
    internals.camera.position.set(2.4, 2.2, 1.6);
    internals.userOrbited = true;
    scene.setOverlayHud(false);
    expect(scene.metrics().camera.x).toBeCloseTo(2.4, 5);
    expect(scene.metrics().camera.y).toBeCloseTo(2.2, 5);
    expect(scene.metrics().camera.z).toBeCloseTo(1.6, 5);
    scene.resetCamera();
    const reset = scene.metrics().camera;
    expect(reset.x).toBeCloseTo(home.x, 5);
    expect(reset.y).toBeCloseTo(home.y, 5);
    expect(reset.z).toBeCloseTo(home.z, 5);
    expect(reset.target.x).toBeCloseTo(home.target.x, 5);
    expect(reset.target.y).toBeCloseTo(home.target.y, 5);
    expect(reset.target.z).toBeCloseTo(home.target.z, 5);
    const center = scene.pointAt(400, 300);
    expect(center).not.toBeNull();
    expect(Math.abs(center!.x)).toBeLessThan(0.02);
    expect(Math.abs(center!.y)).toBeLessThan(0.05);
  } finally {
    scene.destroy();
  }
});
