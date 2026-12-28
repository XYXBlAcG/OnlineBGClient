// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { PoolTableShell } from "../src/client/pool/PoolTableShell";
import { PoolRules } from "../src/domain/pool/rules";

const view = new PoolRules(() => 0.42).create(2, false, {
  pool: { mode: "eight-ball", shotSeconds: 60, assist: true },
}).view;

function stubMedia(compact: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: compact && query.includes("max-height: 560px"),
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  }));
}

function renderShell(
  overrides: Partial<Parameters<typeof PoolTableShell>[0]> = {},
) {
  return renderToStaticMarkup(
    <PoolTableShell
      view={view}
      remaining={57}
      power={0}
      onPower={() => {}}
      onShoot={() => {}}
      spin={{ x: 0, y: 0 }}
      onSpin={() => {}}
      elevation={0}
      onElevation={() => {}}
      predict={false}
      onPredict={() => {}}
      renderer="3d"
      onRendererToggle={() => {}}
      onResetCamera={() => {}}
      cameraMode="aim"
      onCameraToggle={() => {}}
      hint="拖动蓄力，右键旋转视角"
      disabled={false}
      replay={false}
      {...overrides}
    >
      <div className="pool-canvas pool-canvas-3d" />
    </PoolTableShell>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it("shows the zero-power readout with a drag prompt in the desktop HUD", () => {
  stubMedia(false);
  const html = renderShell();
  expect(html).not.toContain("pool-table-immersive");
  expect(html).toContain("pool-power-track");
  expect(html).toContain("力度 0%");
  expect(html).toContain("拖动设置力度");
  expect(html).not.toContain('aria-label="击球力度"');
  const active = renderShell({ power: 0.32 });
  expect(active).toContain("力度 32%");
  expect(active).not.toContain("拖动设置力度");
  expect(active.match(/力度 32%/g)).toHaveLength(1);
});

it("keeps the immersive bar to power and shoot with secondary controls in 更多", () => {
  stubMedia(true);
  const html = renderShell();
  expect(html).toContain("pool-table-immersive");
  expect(html).toContain("pool-hud-compact");
  expect(html).toContain('aria-label="击球力度"');
  expect(html).toContain("拖动设置力度");
  const label = html.match(
    /<span class="pool-touch-power-label"[^>]*>([^<]*)<\/span>/,
  );
  expect(label?.[1]).toBe("拖动设置力度");
  const shot = html.match(/<button[^>]*>击球<\/button>/)?.[0] ?? "";
  expect(shot).toContain('disabled=""');
  expect(html).toContain(">更多</summary>");
  const detailsStart = html.indexOf("<details");
  const detailsEnd = html.indexOf("</details>");
  expect(detailsStart).toBeGreaterThan(-1);
  expect(detailsEnd).toBeGreaterThan(detailsStart);
  const panel = html.slice(detailsStart, detailsEnd);
  for (const text of [
    "预计轨迹",
    "转视角",
    "复位",
    "2D",
    "杆身",
    "高杆",
    "低杆",
    "左塞",
    "中杆",
  ]) {
    expect(panel).toContain(text);
  }
  const bar = html.slice(html.indexOf("pool-compact-bar"), detailsStart);
  for (const text of ["预计轨迹", "转视角", "复位", "高杆", "杆身"]) {
    expect(bar).not.toContain(text);
  }
  expect(html).not.toContain("pool-compact-meta");
  expect(html.match(/拖动设置力度/g)).toHaveLength(1);
  expect(html.match(/杆身 8°/g)).toHaveLength(1);
  expect(readFileSync("src/client/pool/pool.css", "utf8")).toContain(
    ".pool-touch-shot button[data-button-variant]:disabled",
  );
});

it("replaces the immersive zero-power prompt with the live percentage", () => {
  stubMedia(true);
  const html = renderShell({ power: 0.32 });
  const label = html.match(
    /<span class="pool-touch-power-label"[^>]*>([^<]*)<\/span>/,
  );
  expect(label?.[1]).toBe("力度 32%");
  expect(html).not.toContain("拖动设置力度");
  const shot = html.match(/<button[^>]*>击球<\/button>/)?.[0] ?? "";
  expect(shot).not.toBe("");
  expect(shot).not.toContain("disabled");
});
