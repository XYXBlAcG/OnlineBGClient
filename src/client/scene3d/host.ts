import * as THREE from "three";
import {
  pixelRatioFor,
  postSettings,
  type Scene3dQuality,
} from "./environment";
import {
  createPostPipeline,
  type PostOptions,
  type PostPipeline,
} from "./post";

export function sceneSize(
  width: number,
  height: number,
): { width: number; height: number } | null {
  return Number.isFinite(width) &&
    Number.isFinite(height) &&
    width > 0 &&
    height > 0
    ? { width, height }
    : null;
}

export interface RendererHostOptions {
  quality: Scene3dQuality;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  antialias?: boolean;
  minPixelRatio?: number;
  alpha?: boolean;
  shadows?: boolean;
  post?: boolean;
  postOptions?: PostOptions;
  autoDegrade?: boolean;
  rendererFactory?: () => THREE.WebGLRenderer;
  onContextLost?: () => void;
  onResize?: (width: number, height: number) => void;
  onSizePending?: () => void;
  onDegrade?: (averageFrameMs: number) => void;
  onError?: (error: unknown) => void;
}

export class RendererHost {
  readonly renderer: THREE.WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  private post?: PostPipeline;
  private observer?: ResizeObserver;
  private frame = 0;
  private resizeFrame = 0;
  private resizeAttempts = 0;
  private width = 0;
  private height = 0;
  private degraded = false;
  private disposed = false;
  private startedAt = 0;
  private perfLast = 0;
  private perfFrames = 0;
  private perfTime = 0;

  constructor(
    private container: HTMLElement,
    private options: RendererHostOptions,
  ) {
    const renderer =
      options.rendererFactory?.() ??
      new THREE.WebGLRenderer({
        antialias: options.antialias ?? true,
        alpha: options.alpha ?? true,
      });
    this.renderer = renderer;
    this.canvas = renderer.domElement;
    renderer.domElement.addEventListener(
      "webglcontextlost",
      this.contextLost,
    );
    renderer.setPixelRatio(this.targetPixelRatio());
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled =
      options.shadows ?? options.quality !== "performance";
    renderer.shadowMap.type = THREE.PCFShadowMap;
    container.append(renderer.domElement);
    if (options.post ?? postSettings(options.quality).enabled)
      this.post = createPostPipeline(
        renderer,
        options.scene,
        options.camera,
        { ...postSettings(options.quality), ...options.postOptions },
      );
    this.observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(() => this.resize());
    this.observer?.observe(container);
  }

  private targetPixelRatio(): number {
    return Math.max(this.options.minPixelRatio ?? 1, pixelRatioFor(this.options.quality));
  }

  get pixelRatio(): number {
    return this.renderer.getPixelRatio();
  }

  get webglVersion(): "WebGL2" | "WebGL1" {
    return this.renderer.capabilities.isWebGL2 ? "WebGL2" : "WebGL1";
  }

  get renderCalls(): number {
    return this.renderer.info.render.calls;
  }

  get renderTriangles(): number {
    return this.renderer.info.render.triangles;
  }

  resize(): boolean {
    if (this.disposed) return false;
    const size = sceneSize(this.container.clientWidth, this.container.clientHeight);
    if (!size) {
      this.options.onSizePending?.();
      this.scheduleResize();
      return false;
    }
    this.resizeAttempts = 0;
    this.width = size.width;
    this.height = size.height;
    try {
      this.renderer.setPixelRatio(
        this.degraded ? 1 : this.targetPixelRatio(),
      );
      this.renderer.setSize(size.width, size.height, false);
      this.post?.resize(size.width, size.height);
      const camera = this.options.camera;
      camera.aspect = size.width / size.height;
      camera.updateProjectionMatrix();
      this.options.onResize?.(size.width, size.height);
      this.render();
    } catch (error) {
      this.options.onError?.(error);
      return false;
    }
    return true;
  }

  degrade(): void {
    if (this.degraded || this.disposed) return;
    this.degraded = true;
    this.canvas.dataset.quality = "degraded";
    this.post?.dispose();
    this.post = undefined;
    if (this.width && this.height) this.resize();
  }

  start(frame: (now: number) => void): void {
    this.startedAt = performance.now();
    const tick = (now: number) => {
      if (this.disposed) return;
      this.frame = requestAnimationFrame(tick);
      this.trackPerformance(now);
      try {
        frame(now);
        this.render();
      } catch (error) {
        this.options.onError?.(error);
      }
    };
    tick(performance.now());
  }

  // Drops the post chain when the device sustains sub-30fps well after warm-up.
  private trackPerformance(now: number) {
    if (!this.options.autoDegrade || !this.post || this.degraded) return;
    if (!this.perfLast) {
      this.perfLast = now;
      return;
    }
    const delta = now - this.perfLast;
    this.perfLast = now;
    if (delta <= 0 || delta > 250) return;
    if (now - this.startedAt < 2400) return;
    this.perfFrames++;
    this.perfTime += delta;
    if (this.perfFrames < 90) return;
    const average = this.perfTime / this.perfFrames;
    this.perfFrames = 0;
    this.perfTime = 0;
    if (average > 34) {
      this.degrade();
      this.options.onDegrade?.(average);
    }
  }

  render(): void {
    if (this.disposed) return;
    if (this.post) this.post.render();
    else this.renderer.render(this.options.scene, this.options.camera);
  }

  destroy(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.cancelResize();
    this.observer?.disconnect();
    this.observer = undefined;
    this.canvas.removeEventListener("webglcontextlost", this.contextLost);
    this.post?.dispose();
    this.post = undefined;
    this.renderer.dispose();
    this.canvas.remove();
  }

  private contextLost = (event: Event) => {
    event.preventDefault();
    this.options.onContextLost?.();
  };

  private scheduleResize() {
    if (this.resizeFrame) return;
    if (this.resizeAttempts++ > 600) {
      this.options.onError?.(new Error("3D 画布尺寸为 0，请检查页面布局"));
      return;
    }
    const schedule =
      typeof requestAnimationFrame === "undefined"
        ? (callback: () => void) => setTimeout(callback, 16)
        : requestAnimationFrame;
    this.resizeFrame = schedule(() => {
      this.resizeFrame = 0;
      this.resize();
    }) as unknown as number;
  }

  private cancelResize() {
    if (!this.resizeFrame) return;
    if (typeof cancelAnimationFrame === "function")
      cancelAnimationFrame(this.resizeFrame);
    else clearTimeout(this.resizeFrame);
    this.resizeFrame = 0;
  }
}
