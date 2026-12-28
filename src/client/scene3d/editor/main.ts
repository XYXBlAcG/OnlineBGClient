import * as THREE from "three";
import { createCheckersDiorama } from "../checkersDiorama";
import {
  DIORAMA_DEFAULTS,
  DIORAMA_ITEMS,
  DIORAMA_STORAGE_KEY,
  cloneLayout,
  dioramaFitPoints,
  rotateXZ,
  sameLayout,
  sanitizeLayout,
  type DioramaKind,
  type DioramaLayout,
  type DioramaPlacement,
} from "../dioramaLayout";
import { createFlightDiorama } from "../flightDiorama";
import { RendererHost } from "../host";
import { createToyKit, disposeKit, type ToyKit } from "../propKit";
import {
  SCENE_LIGHTING_PRESETS,
  applySceneBackdrop,
  applySceneEnvironment,
  createSceneLights,
} from "../scenePresets";
import { applyRepeat, carpetTexture } from "../textures";
import type { DioramaHandle } from "../toyProps";
import { fitProtectedFixedCamera } from "./cameraFit";
import {
  DEFAULT_CONST_NAMES,
  convexHull2D,
  exportFileName,
  generateDefaultLayoutCode,
  layoutToJson,
  layoutsBundleToJson,
  parseLayoutImport,
  pointInConvexPolygon,
  type Point2,
} from "./layoutIO";
import {
  clearGroup,
  disposeObject3D,
  extrudeXZ,
  projectToScreen,
  roundedRectPoints,
  starPolygonPoints,
} from "../toyTable";
import "./editor.css";

const KINDS: DioramaKind[] = ["checkers", "flight"];
const KIND_LABELS: Record<DioramaKind, string> = {
  checkers: "跳棋",
  flight: "飞行棋",
};
const BOARD_BOTTOM = -0.62;
const BOARD_TOP = 0.085;
const OUTER_RADIUS = 7.72;
const INNER_RADIUS = 3.86;
const FELT_Y = -0.62;
const MAP_TOP = 0.055;
const HUB_RADIUS = 2.08;
const HUB_TOP = 0.225;
const HALF_BOARD = 9.16;
const MOVE_MIN = -26;
const MOVE_MAX = 26;
const SCALE_MIN = 0.35;
const SCALE_MAX = 2.4;
const PICK_RADIUS = 34;
const MOVE_STEP = 0.05;

type FieldKey = "x" | "z" | "ry" | "scale";

interface FieldDef {
  key: FieldKey;
  label: string;
  min: number;
  max: number;
  step: number;
}

const FIELD_DEFS: FieldDef[] = [
  { key: "x", label: "位置 X", min: MOVE_MIN, max: MOVE_MAX, step: 0.05 },
  { key: "z", label: "位置 Z", min: MOVE_MIN, max: MOVE_MAX, step: 0.05 },
  { key: "ry", label: "旋转", min: -180, max: 180, step: 1 },
  { key: "scale", label: "缩放", min: SCALE_MIN, max: SCALE_MAX, step: 0.01 },
];

function groundY(kind: DioramaKind) {
  return kind === "checkers" ? BOARD_BOTTOM : FELT_Y;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function roundStep(value: number, step: number) {
  return Math.round(Math.round(value / step) * step * 1000) / 1000;
}

function wrapAngle(value: number) {
  const tau = Math.PI * 2;
  return ((((value + Math.PI) % tau) + tau) % tau) - Math.PI;
}

function readDisplay(p: DioramaPlacement, key: FieldKey) {
  if (key === "ry") return (p.ry * 180) / Math.PI;
  return p[key];
}

function writeDisplay(p: DioramaPlacement, key: FieldKey, value: number) {
  if (key === "ry") {
    p.ry = wrapAngle((value * Math.PI) / 180);
    return;
  }
  if (key === "scale") {
    p.scale = clamp(value, SCALE_MIN, SCALE_MAX);
    return;
  }
  p[key] = clamp(value, MOVE_MIN, MOVE_MAX);
}

function formatDisplay(p: DioramaPlacement, key: FieldKey) {
  const value = readDisplay(p, key);
  if (key === "ry") return String(Math.round(value * 10) / 10);
  return String(Math.round(value * 100) / 100);
}

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function makeButton(label: string, className: string, onClick: () => void) {
  const button = h("button", className, label);
  button.type = "button";
  button.addEventListener("click", onClick);
  return button;
}

const app = document.getElementById("app");
if (!app) throw new Error("缺少 #app 容器");

const shell = h("div", "de-shell");
const panel = h("aside", "de-panel");
const title = h("h1", "de-title", "布景布局");
const tabs = h("div", "de-tabs");
tabs.setAttribute("role", "tablist");
tabs.setAttribute("aria-label", "布景场景");
const itemsBox = h("div", "de-items");
itemsBox.setAttribute("role", "group");
itemsBox.setAttribute("aria-label", "物件列表");
const props = h("section", "de-props");
props.setAttribute("aria-label", "选中物件参数");
const propsHead = h("div", "de-props-head");
const propName = h("span", "de-prop-name", "未选中物件");
const stateTag = h("span", "de-state", "默认布局");
propsHead.append(propName, stateTag);
const fieldsBox = h("div", "de-fields");
props.append(propsHead, fieldsBox);
const actions = h("div", "de-actions");
const ioActions = h("div", "de-actions de-actions-io");
const importBox = h("section", "de-io");
importBox.hidden = true;
importBox.setAttribute("aria-label", "导入 JSON");
const importField = h("label", "de-io-field");
const importFieldLabel = h("span", "de-io-label", "粘贴布局 JSON");
const importArea = h("textarea", "de-io-text");
importArea.rows = 6;
importArea.spellcheck = false;
importArea.placeholder = '{"pool":{"x":0,"z":0,"ry":0,"scale":1}}';
importArea.setAttribute("aria-label", "布局 JSON 内容");
importArea.addEventListener("input", () => {
  if (importMsg.dataset.tone === "error") setImportMessage([]);
});
importField.append(importFieldLabel, importArea);
const importActions = h("div", "de-io-actions");
const applyImportBtn = makeButton("应用", "de-action de-io-apply", () =>
  applyImport(),
);
applyImportBtn.dataset.action = "import-apply";
const cancelImportBtn = makeButton("取消", "de-action", () => closeImport());
cancelImportBtn.dataset.action = "import-cancel";
importActions.append(applyImportBtn, cancelImportBtn);
const importMsg = h("div", "de-io-msg");
importMsg.setAttribute("role", "status");
importMsg.setAttribute("aria-live", "polite");
importBox.append(importField, importActions, importMsg);
const feedback = h("p", "de-feedback", "");
feedback.setAttribute("role", "status");
feedback.setAttribute("aria-live", "polite");
const notes = h("div", "de-notes");
notes.append(
  h(
    "p",
    "de-note",
    "点击画面或列表选中物件，拖动即可移动；方向键微调，Q / E 旋转，按住 Shift 加速，Ctrl / ⌘ + Z 撤销，Ctrl / ⌘ + Shift + Z 重做。",
  ),
  h(
    "p",
    "de-note",
    "镜头与游戏内一致。玩家看不到这个页面，游戏也不读取这里的草稿；定稿后生成默认表写入内置默认布局即可。",
  ),
);
panel.append(
  title,
  tabs,
  itemsBox,
  props,
  actions,
  ioActions,
  importBox,
  feedback,
  notes,
);
const stage = h("main", "de-stage");
const canvasMount = h("div", "de-canvas");
stage.append(canvasMount);
shell.append(panel, stage);
app.append(shell);

const fields: { def: FieldDef; range: HTMLInputElement; number: HTMLInputElement }[] = [];
for (const def of FIELD_DEFS) {
  const row = h("label", "de-field");
  const name = h("span", "de-field-label", def.label);
  const range = h("input");
  range.type = "range";
  range.min = String(def.min);
  range.max = String(def.max);
  range.step = String(def.step);
  range.setAttribute("aria-label", `${def.label}滑块`);
  const number = h("input");
  number.type = "number";
  number.min = String(def.min);
  number.max = String(def.max);
  number.step = String(def.step);
  number.inputMode = "decimal";
  number.setAttribute("aria-label", def.label);
  row.append(name, range, number);
  fieldsBox.append(row);
  fields.push({ def, range, number });
}

const undoBtn = makeButton("撤销", "de-action", () => undo());
undoBtn.dataset.action = "undo";
const resetBtn = makeButton("恢复默认", "de-action", () => resetKind());
resetBtn.dataset.action = "reset";
const copyBtn = makeButton("复制 JSON", "de-action", () => void copyLayout());
copyBtn.dataset.action = "copy";
actions.append(undoBtn, resetBtn, copyBtn);
const importBtn = makeButton("导入 JSON", "de-action", () => toggleImport());
importBtn.dataset.action = "import";
importBtn.setAttribute("aria-expanded", "false");
const codeBtn = makeButton("生成默认表代码", "de-action", () =>
  void copyDefaultCode(),
);
codeBtn.dataset.action = "default-code";
codeBtn.title = "复制可直接粘贴进 dioramaLayout.ts 的 TS 代码";
const exportBtn = makeButton("导出当前", "de-action", () => exportCurrent());
exportBtn.dataset.action = "export-one";
exportBtn.title = "下载当前场景的布局 JSON";
const exportAllBtn = makeButton("导出双场景", "de-action", () =>
  exportAll(),
);
exportAllBtn.dataset.action = "export-all";
exportAllBtn.title = "下载跳棋与飞行棋两个场景的布局 JSON";
ioActions.append(importBtn, codeBtn, exportBtn, exportAllBtn);

const layouts: Record<DioramaKind, DioramaLayout> = {
  checkers: cloneLayout(DIORAMA_DEFAULTS.checkers),
  flight: cloneLayout(DIORAMA_DEFAULTS.flight),
};
const undoStack: Record<DioramaKind, DioramaLayout[]> = {
  checkers: [],
  flight: [],
};
const redoStack: Record<DioramaKind, DioramaLayout[]> = {
  checkers: [],
  flight: [],
};

let kind: DioramaKind = "checkers";
let selectedId: string | null = null;
let hoverId: string | null = null;
let editKey = "";
let editStamp = 0;
let saveTimer = 0;

const kit: ToyKit = createToyKit();
const keepKit = new Set<unknown>();
for (const value of Object.values(kit.mats)) {
  keepKit.add(value);
  if (value instanceof THREE.Material) {
    for (const aspect of Object.values(value)) {
      if (aspect instanceof THREE.Texture) keepKit.add(aspect);
    }
  }
}

const helperDotGeo = new THREE.RingGeometry(0.16, 0.27, 24);
const helperPaleMat = new THREE.MeshBasicMaterial({
  color: 0xfff4dc,
  transparent: true,
  opacity: 0.4,
  depthTest: false,
  depthWrite: false,
  side: THREE.DoubleSide,
  toneMapped: false,
});
const helperHoverMat = new THREE.MeshBasicMaterial({
  color: 0xffd27a,
  transparent: true,
  opacity: 0.72,
  depthTest: false,
  depthWrite: false,
  side: THREE.DoubleSide,
  toneMapped: false,
});
const helperSelectedMat = new THREE.MeshBasicMaterial({
  color: 0xffd27a,
  transparent: true,
  opacity: 0.95,
  depthTest: false,
  depthWrite: false,
  side: THREE.DoubleSide,
  toneMapped: false,
});
const helperLineMat = new THREE.LineBasicMaterial({
  color: 0xffd27a,
  transparent: true,
  opacity: 0.85,
  depthTest: false,
  toneMapped: false,
});
for (const value of [
  helperDotGeo,
  helperPaleMat,
  helperHoverMat,
  helperSelectedMat,
  helperLineMat,
]) {
  keepKit.add(value);
}

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 140);
camera.position.set(0, 16, 12);
const base = new THREE.Group();
const helper = new THREE.Group();
scene.add(base, helper);

let diorama: DioramaHandle | undefined;
let host: RendererHost;
let viewportWidth = 0;
let viewportHeight = 0;
let layoutDirty = true;
let helperDirty = true;
const motion =
  typeof window.matchMedia === "function"
    ? !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : true;

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -groundY(kind));
const dragState: {
  id: string;
  offsetX: number;
  offsetZ: number;
  pointerId: number;
  moved: boolean;
} = { id: "", offsetX: 0, offsetZ: 0, pointerId: -1, moved: false };
let dragging = false;

interface HelperEntry {
  dot: THREE.Mesh;
  halo?: THREE.Mesh;
  reachLine?: THREE.Line;
  tip?: THREE.Mesh;
}
const helperEntries = new Map<string, HelperEntry>();

interface PickShape {
  id: string;
  anchorX: number;
  anchorY: number;
  anchorVisible: boolean;
  hull: Point2[];
}
let pickCache: PickShape[] | null = null;

function currentLayout() {
  return layouts[kind];
}

function loadDraft() {
  try {
    const raw = localStorage.getItem(DIORAMA_STORAGE_KEY);
    if (!raw) return;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return;
    const record = parsed as Record<string, unknown>;
    layouts.checkers = sanitizeLayout("checkers", record.checkers);
    layouts.flight = sanitizeLayout("flight", record.flight);
  } catch {
    // Stored drafts are best-effort; fall back to the built-in layouts.
  }
}

function saveNow() {
  window.clearTimeout(saveTimer);
  saveTimer = 0;
  try {
    localStorage.setItem(
      DIORAMA_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        checkers: layouts.checkers,
        flight: layouts.flight,
      }),
    );
  } catch {
    // Private mode or storage disabled: the editor still works in memory.
  }
}

function scheduleSave() {
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(saveNow, 180);
}

function isModified(next: DioramaKind) {
  return !sameLayout(layouts[next], DIORAMA_DEFAULTS[next]);
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return fallbackCopy(text);
  }
}

function flashButton(button: HTMLButtonElement, text: string, restore: string) {
  button.textContent = text;
  window.setTimeout(() => {
    button.textContent = restore;
  }, 1400);
}

function setFeedback(text: string, tone: "ok" | "error" | "" = "") {
  feedback.textContent = text;
  feedback.dataset.tone = tone;
}

async function copyLayout() {
  const text = layoutToJson(currentLayout());
  const ok = await copyText(text);
  flashButton(copyBtn, ok ? "已复制" : "复制失败", "复制 JSON");
}

async function copyDefaultCode() {
  const code = generateDefaultLayoutCode(kind, currentLayout());
  const ok = await copyText(code);
  flashButton(codeBtn, ok ? "已复制" : "失败", "生成默认表代码");
  setFeedback(
    ok
      ? `已复制 ${DEFAULT_CONST_NAMES[kind]} 代码`
      : "无法写入剪贴板，请检查浏览器权限",
    ok ? "ok" : "error",
  );
}

function setImportMessage(lines: string[], tone: "error" | "info" = "info") {
  importMsg.replaceChildren();
  importMsg.dataset.tone = lines.length ? tone : "";
  importArea.removeAttribute("aria-invalid");
  if (lines.length === 0) return;
  if (tone === "error") importArea.setAttribute("aria-invalid", "true");
  if (lines.length === 1) {
    importMsg.textContent = lines[0];
    return;
  }
  const list = h("ul", "de-io-list");
  for (const line of lines) list.append(h("li", "", line));
  importMsg.append(list);
}

function openImport() {
  importBox.hidden = false;
  importBtn.setAttribute("aria-expanded", "true");
  setImportMessage([]);
  importArea.focus();
}

function closeImport() {
  importBox.hidden = true;
  importBtn.setAttribute("aria-expanded", "false");
  setImportMessage([]);
}

function toggleImport() {
  if (importBox.hidden) openImport();
  else closeImport();
}

function applyImport() {
  const result = parseLayoutImport(importArea.value, kind);
  if (!result.ok) {
    setImportMessage(result.errors, "error");
    importArea.focus();
    setFeedback("导入失败，当前布局未改动", "error");
    return;
  }
  if (sameLayout(layouts[kind], result.layout)) {
    closeImport();
    setFeedback(`导入内容与当前${KIND_LABELS[kind]}布景一致，未改动`, "ok");
    return;
  }
  beginEdit(`import:${kind}`, true);
  layouts[kind] = result.layout;
  editKey = "";
  editStamp = 0;
  afterLayoutChange();
  saveNow();
  closeImport();
  const prefix =
    result.source === "bundle"
      ? `已从双场景包装导入${KIND_LABELS[kind]}布景`
      : `已导入${KIND_LABELS[kind]}布景`;
  if (result.warnings.length > 0) {
    setFeedback(
      `${prefix}；${result.warnings.length} 条提示：${result.warnings.join("；")}`,
      "ok",
    );
  } else {
    setFeedback(prefix, "ok");
  }
}

function downloadJson(filename: string, text: string) {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportCurrent() {
  const filename = exportFileName(kind);
  downloadJson(filename, layoutToJson(currentLayout()));
  setFeedback(`已导出${KIND_LABELS[kind]}布景：${filename}`, "ok");
}

function exportAll() {
  const filename = exportFileName("all");
  downloadJson(filename, layoutsBundleToJson(layouts));
  setFeedback(`已导出双场景布局：${filename}`, "ok");
}

function fallbackCopy(text: string) {
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.append(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  area.remove();
  return ok;
}

function syncStatus() {
  const modified = isModified(kind);
  stateTag.textContent = modified ? "已修改·草稿自动保存" : "默认布局";
  stateTag.dataset.default = modified ? "false" : "true";
  undoBtn.disabled = undoStack[kind].length === 0;
  resetBtn.disabled = !modified;
  copyBtn.disabled = false;
  for (const tab of tabs.children) {
    const tabKind = (tab as HTMLElement).dataset.kind as DioramaKind | undefined;
    if (tabKind) tab.classList.toggle("is-modified", isModified(tabKind));
  }
}

function syncFieldValues() {
  const p = selectedId ? currentLayout()[selectedId] : undefined;
  const active = document.activeElement;
  for (const field of fields) {
    field.range.disabled = !p;
    field.number.disabled = !p;
    if (!p) {
      if (active !== field.range) field.range.value = String(field.def.min);
      if (active !== field.number) field.number.value = "";
      continue;
    }
    const display = readDisplay(p, field.def.key);
    if (active !== field.range) field.range.value = String(display);
    if (active !== field.number) field.number.value = formatDisplay(p, field.def.key);
  }
}

function syncSelectionUI() {
  for (const button of itemsBox.children) {
    const id = (button as HTMLElement).dataset.id;
    const selected = id === selectedId;
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", selected ? "true" : "false");
  }
  for (const tab of tabs.children) {
    const tabKind = (tab as HTMLElement).dataset.kind;
    const active = tabKind === kind;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", active ? "true" : "false");
  }
  const meta = selectedId
    ? DIORAMA_ITEMS[kind].find((item) => item.id === selectedId)
    : undefined;
  propName.textContent = meta ? meta.label : "未选中物件";
}

function renderItems() {
  itemsBox.replaceChildren();
  for (const meta of DIORAMA_ITEMS[kind]) {
    const button = makeButton(meta.label, "de-item", () => selectItem(meta.id));
    button.dataset.id = meta.id;
    itemsBox.append(button);
  }
}

function selectItem(id: string | null) {
  if (selectedId === id) return;
  selectedId = id;
  hoverId = null;
  helperDirty = true;
  syncSelectionUI();
  syncFieldValues();
}

function beginEdit(key: string, force = false) {
  const now = performance.now();
  if (force || key !== editKey || now - editStamp > 700) {
    const stack = undoStack[kind];
    const snapshot = cloneLayout(layouts[kind]);
    const top = stack[stack.length - 1];
    if (!top || !sameLayout(top, snapshot)) {
      stack.push(snapshot);
      if (stack.length > 60) stack.shift();
      redoStack[kind].length = 0;
    }
  }
  editKey = key;
  editStamp = now;
  syncStatus();
}

function syncEditChrome() {
  syncFieldValues();
  syncStatus();
  scheduleSave();
}

function afterLayoutChange() {
  layoutDirty = true;
  pickCache = null;
  syncEditChrome();
}

const FLIGHT_GARLAND_ANCHORS = new Set([
  "leftPole",
  "rightPole",
  "leftPost",
  "rightPost",
]);
const BEAM_ANCHORS: Record<DioramaKind, Set<string>> = {
  checkers: new Set(["pool", "door"]),
  flight: new Set(["globe", "door"]),
};

function needsFullRebuild(
  targetKind: DioramaKind,
  id: string,
  field?: FieldKey,
) {
  if (targetKind === "flight" && FLIGHT_GARLAND_ANCHORS.has(id)) return true;
  if (
    (field === "ry" || field === "scale") &&
    BEAM_ANCHORS[targetKind].has(id)
  ) {
    return true;
  }
  return false;
}

function afterItemChange(id: string, field?: FieldKey) {
  const p = currentLayout()[id];
  if (!needsFullRebuild(kind, id, field) && p && diorama?.moveItem) {
    diorama.moveItem(id, p);
    frameCamera();
    helperDirty = true;
  } else {
    layoutDirty = true;
    pickCache = null;
  }
  syncEditChrome();
}

function afterDragMove(id: string) {
  const p = currentLayout()[id];
  if (p && diorama?.moveItem) {
    diorama.moveItem(id, p);
  } else {
    layoutDirty = true;
  }
  pickCache = null;
  syncHelperItem(id);
  syncEditChrome();
}

function undo() {
  const stack = undoStack[kind];
  const previous = stack.pop();
  if (!previous) return;
  const redo = redoStack[kind];
  redo.push(cloneLayout(layouts[kind]));
  if (redo.length > 60) redo.shift();
  layouts[kind] = previous;
  editKey = "";
  editStamp = 0;
  afterLayoutChange();
}

function redo() {
  const redo = redoStack[kind];
  const next = redo.pop();
  if (!next) return;
  const stack = undoStack[kind];
  stack.push(cloneLayout(layouts[kind]));
  if (stack.length > 60) stack.shift();
  layouts[kind] = next;
  editKey = "";
  editStamp = 0;
  afterLayoutChange();
}

function resetKind() {
  if (!isModified(kind)) return;
  beginEdit(`reset:${kind}`, true);
  layouts[kind] = cloneLayout(DIORAMA_DEFAULTS[kind]);
  editKey = "";
  editStamp = 0;
  afterLayoutChange();
}

function frameCamera() {
  if (!viewportWidth || !viewportHeight) return;
  camera.aspect = viewportWidth / viewportHeight;
  camera.fov = 34;
  camera.near = 0.1;
  pickCache = null;
  const fitPoints = dioramaFitPoints(kind, currentLayout());
  const points: THREE.Vector3[] = [];
  if (kind === "checkers") {
    const target = new THREE.Vector3(0, 0.05, 0.15);
    const direction = new THREE.Vector3(0, 1.16, 0.98).normalize();
    for (const [x, z] of starPolygonPoints(OUTER_RADIUS - 0.1, INNER_RADIUS)) {
      points.push(
        new THREE.Vector3(x, BOARD_BOTTOM, z),
        new THREE.Vector3(x, 0.7, z),
      );
    }
    for (const point of fitPoints) {
      points.push(
        new THREE.Vector3(point.x, point.y + BOARD_BOTTOM, point.z),
      );
    }
    fitProtectedFixedCamera(
      camera,
      target,
      direction,
      points,
      {
        left: 0.95,
        right: 0.95,
        top: 0.92,
        bottom: 0.94,
      },
      120,
    );
    return;
  }
  const target = new THREE.Vector3(0, 0.02, 0.08);
  const direction = new THREE.Vector3(0, 1.16, 1.04).normalize();
  for (const x of [-HALF_BOARD, HALF_BOARD]) {
    for (const z of [-HALF_BOARD, HALF_BOARD]) {
      for (const y of [FELT_Y, 0.72]) {
        points.push(new THREE.Vector3(x, y, z));
      }
    }
  }
  for (const point of fitPoints) {
    points.push(new THREE.Vector3(point.x, point.y + FELT_Y, point.z));
  }
  fitProtectedFixedCamera(
    camera,
    target,
    direction,
    points,
    {
      left: 0.95,
      right: 0.95,
      top: 0.93,
      bottom: 0.94,
    },
    140,
  );
}

function disposeDiorama() {
  if (!diorama) return;
  scene.remove(diorama.group);
  disposeObject3D(diorama.group, keepKit);
  diorama = undefined;
}

function rebuildDiorama() {
  disposeDiorama();
  const layout = currentLayout();
  diorama =
    kind === "checkers"
      ? createCheckersDiorama(kit, layout, { editable: true })
      : createFlightDiorama(kit, layout, { editable: true });
  diorama.group.position.y = groundY(kind);
  scene.add(diorama.group);
  if (!dragging) frameCamera();
  pickCache = null;
  helperDirty = true;
}

function rebuildHelper() {
  clearGroup(helper, true, keepKit);
  helperEntries.clear();
  const layout = currentLayout();
  const gy = groundY(kind);
  for (const meta of DIORAMA_ITEMS[kind]) {
    const p = layout[meta.id];
    if (!p) continue;
    const selected = meta.id === selectedId;
    const hovered = meta.id === hoverId && !selected;
    const dot = new THREE.Mesh(
      helperDotGeo,
      selected ? helperSelectedMat : hovered ? helperHoverMat : helperPaleMat,
    );
    dot.rotation.x = -Math.PI / 2;
    dot.position.set(p.x, gy + 0.03, p.z);
    dot.renderOrder = 9;
    helper.add(dot);
    const entry: HelperEntry = { dot };
    helperEntries.set(meta.id, entry);
    if (!selected) continue;
    const s = p.scale;
    const haloRadius = Math.max(0.45, (meta.pad ?? 0.8) * s);
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(Math.max(0.2, haloRadius - 0.08), haloRadius, 56),
      helperSelectedMat,
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.set(p.x, gy + 0.035, p.z);
    halo.renderOrder = 9;
    helper.add(halo);
    entry.halo = halo;
    if (meta.reach) {
      const [dx, dy, dz] = meta.reach;
      const [wx, wz] = rotateXZ(dx * s, dz * s, p.ry);
      const reachLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(p.x, gy + 0.12 * s, p.z),
          new THREE.Vector3(p.x + wx, gy + dy * s, p.z + wz),
        ]),
        helperLineMat,
      );
      reachLine.frustumCulled = false;
      reachLine.renderOrder = 9;
      helper.add(reachLine);
      entry.reachLine = reachLine;
      const tip = new THREE.Mesh(
        new THREE.RingGeometry(0.14, 0.22, 24),
        helperSelectedMat,
      );
      tip.rotation.x = -Math.PI / 2;
      tip.position.set(p.x + wx, gy + dy * s, p.z + wz);
      tip.renderOrder = 9;
      helper.add(tip);
      entry.tip = tip;
    }
  }
}

function syncHelperItem(id: string) {
  if (helperDirty) {
    helperDirty = false;
    rebuildHelper();
  }
  const entry = helperEntries.get(id);
  const p = currentLayout()[id];
  if (!entry || !p) return;
  const gy = groundY(kind);
  entry.dot.position.set(p.x, gy + 0.03, p.z);
  entry.halo?.position.set(p.x, gy + 0.035, p.z);
  if (!entry.reachLine || !entry.tip) return;
  const meta = DIORAMA_ITEMS[kind].find((item) => item.id === id);
  if (!meta?.reach) return;
  const [dx, dy, dz] = meta.reach;
  const s = p.scale;
  const [wx, wz] = rotateXZ(dx * s, dz * s, p.ry);
  const position = entry.reachLine.geometry.getAttribute(
    "position",
  ) as THREE.BufferAttribute;
  position.setXYZ(0, p.x, gy + 0.12 * s, p.z);
  position.setXYZ(1, p.x + wx, gy + dy * s, p.z + wz);
  position.needsUpdate = true;
  entry.tip.position.set(p.x + wx, gy + dy * s, p.z + wz);
}

function setExposure(kindNow: DioramaKind) {
  applySceneBackdrop(scene, kindNow);
  const preset = SCENE_LIGHTING_PRESETS[kindNow];
  host.renderer.toneMappingExposure = preset.exposure;
  scene.environmentIntensity = preset.hdriIntensity;
}

function addTable(
  group: THREE.Group,
  colors: [string, string],
  repeat: number,
  planeSize: number,
  tint: string,
  y: number,
  sheen: { color: string; radius: number; opacity: number },
) {
  const felt = applyRepeat(carpetTexture(colors[0], colors[1]), repeat, repeat);
  const table = new THREE.Mesh(
    new THREE.PlaneGeometry(planeSize, planeSize),
    new THREE.MeshStandardMaterial({
      map: felt,
      color: tint,
      roughness: 0.96,
      metalness: 0,
    }),
  );
  table.rotation.x = -Math.PI / 2;
  table.position.y = y;
  table.receiveShadow = true;
  group.add(table);
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(sheen.radius, 64),
    new THREE.MeshBasicMaterial({
      color: sheen.color,
      transparent: true,
      opacity: sheen.opacity,
      depthWrite: false,
    }),
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = y + 0.004;
  group.add(glow);
}

function addSceneLights(group: THREE.Group, kindNow: DioramaKind) {
  const lights = createSceneLights(kindNow, { shadowSize: 1024 });
  group.add(
    lights.hemi,
    lights.key,
    lights.key.target,
    lights.fill,
    lights.rim,
  );
}

function buildBase(kindNow: DioramaKind) {
  addSceneLights(base, kindNow);
  if (kindNow === "checkers") {
    addTable(base, ["#176058", "#0c3a34"], 16, 90, "#b9d8d1", BOARD_BOTTOM, {
      color: "#7fe0cf",
      radius: 15.5,
      opacity: 0.055,
    });
    const boardGeo = extrudeXZ(
      starPolygonPoints(OUTER_RADIUS - 0.1, INNER_RADIUS),
      { depth: BOARD_TOP - BOARD_BOTTOM },
    );
    boardGeo.translate(0, BOARD_BOTTOM, 0);
    const board = new THREE.Mesh(
      boardGeo,
      new THREE.MeshStandardMaterial({
        color: "#2a625a",
        roughness: 0.86,
        metalness: 0.02,
      }),
    );
    board.receiveShadow = true;
    base.add(board);
    return;
  }
  addTable(base, ["#173b62", "#0c2442"], 18, 100, "#b7d0ec", FELT_Y, {
    color: "#69b8ff",
    radius: 17,
    opacity: 0.06,
  });
  const boardGeo = extrudeXZ(
    roundedRectPoints(0, 0, 18.32, 18.32, 1.05, 7),
    { depth: MAP_TOP - FELT_Y },
  );
  boardGeo.translate(0, FELT_Y, 0);
  const board = new THREE.Mesh(
    boardGeo,
    new THREE.MeshStandardMaterial({
      color: "#c7a066",
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  board.receiveShadow = true;
  base.add(board);
  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(HUB_RADIUS, HUB_RADIUS, HUB_TOP - MAP_TOP, 48),
    new THREE.MeshStandardMaterial({
      color: "#b58c50",
      roughness: 0.82,
      metalness: 0.02,
    }),
  );
  hub.position.y = (MAP_TOP + HUB_TOP) / 2;
  hub.receiveShadow = true;
  base.add(hub);
}

function pointerToGround(event: PointerEvent, out: THREE.Vector3) {
  const rect = host.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  ndc.set(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1,
  );
  raycaster.setFromCamera(ndc, camera);
  return raycaster.ray.intersectPlane(groundPlane, out);
}

function buildPickShapes(): PickShape[] {
  const rect = host.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return [];
  const layout = currentLayout();
  const gy = groundY(kind);
  const point = new THREE.Vector3();
  const shapes: PickShape[] = [];
  const toScreenPoint = (
    x: number,
    y: number,
    z: number,
  ): Point2 | null => {
    point.set(x, y, z).project(camera);
    if (point.z <= -1 || point.z >= 1) return null;
    return [
      (point.x * 0.5 + 0.5) * rect.width,
      (-point.y * 0.5 + 0.5) * rect.height,
    ];
  };
  for (const meta of DIORAMA_ITEMS[kind]) {
    const p = layout[meta.id];
    if (!p) continue;
    point.set(p.x, gy + 0.25, p.z).project(camera);
    const anchorVisible = point.z > -1 && point.z < 1;
    const anchorX = (point.x * 0.5 + 0.5) * rect.width;
    const anchorY = (-point.y * 0.5 + 0.5) * rect.height;
    const s = p.scale;
    const pad = (meta.pad ?? 1) * s;
    const topY = meta.pole
      ? gy + 0.25 * s + meta.pole * s
      : gy + (meta.tall ?? 0.8) * s;
    const projected: Point2[] = [];
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      const [wx, wz] = rotateXZ(sx * pad, sz * pad, p.ry);
      for (const y of [gy, topY]) {
        const screen = toScreenPoint(p.x + wx, y, p.z + wz);
        if (screen) projected.push(screen);
      }
    }
    if (meta.reach) {
      const [dx, dy, dz] = meta.reach;
      const [wx, wz] = rotateXZ(dx * s, dz * s, p.ry);
      const base = toScreenPoint(p.x, gy + 0.12 * s, p.z);
      if (base) projected.push(base);
      const tip = toScreenPoint(p.x + wx, gy + dy * s, p.z + wz);
      if (tip) projected.push(tip);
    }
    shapes.push({
      id: meta.id,
      anchorX,
      anchorY,
      anchorVisible,
      hull: convexHull2D(projected),
    });
  }
  return shapes;
}

function pickItem(event: PointerEvent): string | null {
  const rect = host.canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return null;
  const px = event.clientX - rect.left;
  const py = event.clientY - rect.top;
  if (!pickCache) pickCache = buildPickShapes();
  let anchorHit: string | null = null;
  let anchorHitDistance = PICK_RADIUS;
  let hullHit: string | null = null;
  let hullHitDistance = Infinity;
  for (const shape of pickCache) {
    const anchorDistance = shape.anchorVisible
      ? Math.hypot(shape.anchorX - px, shape.anchorY - py)
      : Infinity;
    if (anchorDistance < anchorHitDistance) {
      anchorHitDistance = anchorDistance;
      anchorHit = shape.id;
    }
    if (
      shape.hull.length >= 3 &&
      pointInConvexPolygon(px, py, shape.hull) &&
      (hullHit === null || anchorDistance < hullHitDistance)
    ) {
      hullHitDistance = anchorDistance;
      hullHit = shape.id;
    }
  }
  return anchorHit ?? hullHit;
}

function onPointerDown(event: PointerEvent) {
  if (event.button !== 0 || !event.isPrimary) return;
  const hit = pickItem(event);
  if (!hit) {
    selectItem(null);
    host.canvas.style.cursor = "default";
    return;
  }
  const ground = new THREE.Vector3();
  if (!pointerToGround(event, ground)) return;
  const p = currentLayout()[hit];
  dragState.id = hit;
  dragState.offsetX = p.x - ground.x;
  dragState.offsetZ = p.z - ground.z;
  dragState.pointerId = event.pointerId;
  dragState.moved = false;
  dragging = true;
  host.canvas.setPointerCapture(event.pointerId);
  host.canvas.style.cursor = "grabbing";
  selectItem(hit);
  event.preventDefault();
}

function onPointerMove(event: PointerEvent) {
  if (dragging && event.pointerId === dragState.pointerId) {
    const ground = new THREE.Vector3();
    if (!pointerToGround(event, ground)) return;
    const p = currentLayout()[dragState.id];
    if (!p) return;
    const nx = clamp(roundStep(ground.x + dragState.offsetX, MOVE_STEP), MOVE_MIN, MOVE_MAX);
    const nz = clamp(roundStep(ground.z + dragState.offsetZ, MOVE_STEP), MOVE_MIN, MOVE_MAX);
    if (nx === p.x && nz === p.z) return;
    if (!dragState.moved) {
      dragState.moved = true;
      beginEdit(`drag:${dragState.id}`, true);
    }
    p.x = nx;
    p.z = nz;
    afterDragMove(dragState.id);
    return;
  }
  const hit = pickItem(event);
  if (hit !== hoverId) {
    hoverId = hit;
    helperDirty = true;
    host.canvas.style.cursor = hit ? "grab" : "default";
  }
}

function finishDrag(pointerId?: number, release = true) {
  if (!dragging) return;
  if (pointerId !== undefined && pointerId !== dragState.pointerId) return;
  const pid = dragState.pointerId;
  const moved = dragState.moved;
  const id = dragState.id;
  dragging = false;
  dragState.pointerId = -1;
  dragState.id = "";
  dragState.moved = false;
  if (release && pid >= 0 && host.canvas.hasPointerCapture(pid)) {
    host.canvas.releasePointerCapture(pid);
  }
  host.canvas.style.cursor = hoverId ? "grab" : "default";
  if (!moved) return;
  if (needsFullRebuild(kind, id)) {
    layoutDirty = true;
    pickCache = null;
    helperDirty = true;
  } else {
    frameCamera();
  }
  syncEditChrome();
}

function onPointerLeave(event: PointerEvent) {
  if (dragging && event.pointerId === dragState.pointerId) {
    if (host.canvas.hasPointerCapture(event.pointerId)) return;
    finishDrag(event.pointerId, false);
    return;
  }
  if (hoverId !== null) {
    hoverId = null;
    helperDirty = true;
  }
  if (!dragging) host.canvas.style.cursor = "default";
}

function isNativeTextTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) {
    return true;
  }
  if (target instanceof HTMLInputElement) {
    const type = target.type.toLowerCase();
    return ![
      "range",
      "number",
      "checkbox",
      "radio",
      "button",
      "submit",
      "reset",
      "file",
      "color",
    ].includes(type);
  }
  return false;
}

function onKeyDown(event: KeyboardEvent) {
  const target = event.target;
  if (event.key === "Escape" && !importBox.hidden) {
    event.preventDefault();
    closeImport();
    importBtn.focus();
    return;
  }
  if (isNativeTextTarget(target)) return;
  const mod = event.metaKey || event.ctrlKey;
  const lower = event.key.toLowerCase();
  const spinInput =
    target instanceof HTMLInputElement &&
    (target.type === "range" || target.type === "number");
  if (mod && lower === "z") {
    event.preventDefault();
    if (spinInput) target.blur();
    if (event.shiftKey) redo();
    else undo();
    return;
  }
  if (
    target instanceof HTMLElement &&
    target.closest("input, textarea, select")
  ) {
    return;
  }
  if (mod || event.altKey || !selectedId) return;
  const p = currentLayout()[selectedId];
  if (!p) return;
  const step = event.shiftKey ? 0.5 : 0.1;
  const angle = ((event.shiftKey ? 15 : 5) * Math.PI) / 180;
  let changed = false;
  let fieldKey: FieldKey | undefined;
  switch (event.key) {
    case "ArrowLeft":
      beginEdit(`${selectedId}:x`);
      p.x = clamp(roundStep(p.x - step, MOVE_STEP), MOVE_MIN, MOVE_MAX);
      changed = true;
      fieldKey = "x";
      break;
    case "ArrowRight":
      beginEdit(`${selectedId}:x`);
      p.x = clamp(roundStep(p.x + step, MOVE_STEP), MOVE_MIN, MOVE_MAX);
      changed = true;
      fieldKey = "x";
      break;
    case "ArrowUp":
      beginEdit(`${selectedId}:z`);
      p.z = clamp(roundStep(p.z - step, MOVE_STEP), MOVE_MIN, MOVE_MAX);
      changed = true;
      fieldKey = "z";
      break;
    case "ArrowDown":
      beginEdit(`${selectedId}:z`);
      p.z = clamp(roundStep(p.z + step, MOVE_STEP), MOVE_MIN, MOVE_MAX);
      changed = true;
      fieldKey = "z";
      break;
    case "q":
    case "Q":
      beginEdit(`${selectedId}:ry`);
      p.ry = wrapAngle(p.ry - angle);
      changed = true;
      fieldKey = "ry";
      break;
    case "e":
    case "E":
      beginEdit(`${selectedId}:ry`);
      p.ry = wrapAngle(p.ry + angle);
      changed = true;
      fieldKey = "ry";
      break;
    default:
      return;
  }
  if (changed) {
    event.preventDefault();
    afterItemChange(selectedId, fieldKey);
  }
}

function setKind(next: DioramaKind) {
  if (next === kind) return;
  kind = next;
  selectedId = null;
  hoverId = null;
  dragging = false;
  dragState.id = "";
  dragState.pointerId = -1;
  editKey = "";
  editStamp = 0;
  pickCache = null;
  closeImport();
  setFeedback("");
  disposeDiorama();
  clearGroup(base, true, keepKit);
  buildBase(kind);
  setExposure(kind);
  groundPlane.constant = -groundY(kind);
  renderItems();
  layoutDirty = true;
  helperDirty = true;
  syncSelectionUI();
  syncFieldValues();
  syncStatus();
}

function tick(now: number) {
  if (layoutDirty) {
    layoutDirty = false;
    rebuildDiorama();
  }
  if (helperDirty) {
    helperDirty = false;
    rebuildHelper();
  }
  diorama?.update(now, motion);
}

function setupHost() {
  host = new RendererHost(canvasMount, {
    quality: "balanced",
    scene,
    camera,
    antialias: true,
    alpha: false,
    post: true,
    postOptions: { bloom: false, sharpen: false },
    shadows: true,
    onContextLost: () => {
      stateTag.textContent = "WebGL 上下文丢失，请刷新页面";
    },
    onSizePending: () => undefined,
    onResize: (width, height) => {
      viewportWidth = width;
      viewportHeight = height;
      frameCamera();
    },
    onError: (error) => {
      console.error(error);
      stateTag.textContent = "3D 初始化失败";
    },
  });
  host.renderer.toneMapping = THREE.ACESFilmicToneMapping;
  host.renderer.shadowMap.type = THREE.PCFShadowMap;
  host.canvas.style.cursor = "default";
  void applySceneEnvironment(host.renderer, scene, kind);
  host.canvas.addEventListener("pointerdown", onPointerDown);
  host.canvas.addEventListener("pointermove", onPointerMove);
  host.canvas.addEventListener("pointerup", (event) => {
    finishDrag(event.pointerId, true);
  });
  host.canvas.addEventListener("pointercancel", (event) => {
    finishDrag(event.pointerId, true);
  });
  host.canvas.addEventListener("pointerleave", onPointerLeave);
  host.canvas.addEventListener("lostpointercapture", (event) => {
    if (dragging && event.pointerId === dragState.pointerId) {
      finishDrag(event.pointerId, false);
    }
  });
  host.canvas.addEventListener("contextmenu", (event) => event.preventDefault());
}

function initPanel() {
  for (const item of KINDS) {
    const tab = makeButton(KIND_LABELS[item], "de-tab", () => setKind(item));
    tab.dataset.kind = item;
    tab.setAttribute("role", "tab");
    tabs.append(tab);
  }
  for (const field of fields) {
    const { def, range, number } = field;
    range.addEventListener("input", () => {
      const id = selectedId;
      if (!id) return;
      const p = currentLayout()[id];
      if (!p) return;
      beginEdit(`${id}:${def.key}`);
      writeDisplay(p, def.key, Number(range.value));
      number.value = formatDisplay(p, def.key);
      afterItemChange(id, def.key);
    });
    number.addEventListener("input", () => {
      const id = selectedId;
      if (!id) return;
      const p = currentLayout()[id];
      if (!p) return;
      const text = number.value.trim();
      if (!text || !Number.isFinite(Number(text))) return;
      beginEdit(`${id}:${def.key}`);
      writeDisplay(p, def.key, Number(text));
      range.value = String(readDisplay(p, def.key));
      afterItemChange(id, def.key);
    });
    number.addEventListener("blur", () => syncFieldValues());
    number.addEventListener("keydown", (event) => {
      if (event.key === "Enter") number.blur();
    });
  }
}

loadDraft();
initPanel();
renderItems();
buildBase(kind);
setupHost();
setExposure(kind);
host!.resize();
host!.start(tick);
syncSelectionUI();
syncFieldValues();
syncStatus();
window.addEventListener("keydown", onKeyDown);
window.addEventListener("pagehide", saveNow);
window.addEventListener("beforeunload", () => {
  disposeKit(kit);
});
Object.defineProperty(window, "__dioramaEditor", {
  value: {
    getKind: () => kind,
    getSelected: () => selectedId,
    getLayouts: () => layouts,
    select: (id: string | null) => selectItem(id),
    setKind: (next: DioramaKind) => setKind(next),
    screenOf: (id: string) => {
      const p = currentLayout()[id];
      if (!p) return null;
      const rect = host.canvas.getBoundingClientRect();
      const screen = projectToScreen(
        new THREE.Vector3(p.x, groundY(kind) + 0.25, p.z),
        camera,
        rect.width,
        rect.height,
      );
      return { x: rect.left + screen.x, y: rect.top + screen.y };
    },
  },
});
