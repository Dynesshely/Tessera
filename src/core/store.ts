/**
 * 应用状态（单例）：图片池 + 网格布局 + 每格取景 + 样式 + 导出。
 * 所有计算都在本地，唯一持久化是 IndexedDB（原图 + 工程状态）。
 */
import { computed, reactive, ref, shallowRef, watch } from 'vue';
import {
  canvasToBlob,
  clamp,
  composeToCanvas,
  downloadBlob,
  imageTransform,
  timestampName,
  type CellState,
  type ExportFormat,
  type StyleState,
  type WatermarkState,
} from './compose';
import { idbDel, idbGet, idbSet } from './db';
import { fromCanvas, fromBlob, fromFile, imageKey, makeThumb, type SourceImage } from './images';
import {
  computeRects,
  findTemplate,
  normalizeGrid,
  uniformGrid,
  type Insets,
  type LayoutTemplate,
  type Rect,
} from './layout';
import { SAMPLES, renderSamplePhoto } from './samples';

export interface ProjectState {
  v: 2;
  templateId: string;
  customCols: number;
  customRows: number;
  ratio: { w: number; h: number };
  outputWidth: number;
  gap: number;
  insets: Insets;
  radius: number;
  background: string;
  backgroundImageId: string | null;
  watermark: WatermarkState;
  cells: CellState[];
  /** @deprecated 旧存档字段，仅为兼容读取 */
  imageIds: string[];
  /** 图片池的顺序与名字（恢复后名称不丢） */
  imageMeta: { id: string; name: string }[];
  filenamePrefix: string;
}

const PROJECT_KEY = 'tessera:project';
const IMAGE_LIST_KEY = 'tessera:images';

export const DEFAULT_WIDTH = 1600;
export const MIN_WIDTH = 480;
export const MAX_WIDTH = 4000;

function emptyCell(): CellState {
  return { imageId: null, panX: 0, panY: 0, zoom: 1, fit: 'cover' };
}

export const project = reactive<ProjectState>({
  v: 2,
  templateId: '2x2',
  customCols: 2,
  customRows: 2,
  ratio: { w: 4, h: 3 },
  outputWidth: DEFAULT_WIDTH,
  gap: 14,
  insets: { top: 14, right: 14, bottom: 14, left: 14 },
  radius: 10,
  background: '#0b1020',
  backgroundImageId: null,
  watermark: {
    enabled: false,
    text: 'Tessera',
    size: 26,
    opacity: 0.16,
    angle: -28,
    density: 'medium',
    color: '#ffffff',
  },
  cells: [],
  imageIds: [],
  imageMeta: [],
  filenamePrefix: 'tessera',
});

export const images = shallowRef<SourceImage[]>([]);
export const selectedCell = ref<number | null>(0);
export const selectedSource = ref<string | null>(null);
export const revision = ref(0);
export const busy = reactive({ loading: false, exporting: false, hint: '' });
export const toast = ref('');

let toastTimer: number | null = null;

export function bump(): void {
  revision.value++;
}

export function notify(message: string, ms = 2600): void {
  toast.value = message;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toast.value = '';
  }, ms);
}

/* --------------------------------- 派生量 -------------------------------- */

export const template = computed<LayoutTemplate>(() => {
  if (project.templateId.startsWith('custom-')) {
    return uniformGrid(project.customCols, project.customRows);
  }
  return findTemplate(project.templateId) ?? uniformGrid(2, 2);
});

export const canvasSize = computed(() => {
  const w = clampInt(project.outputWidth, MIN_WIDTH, MAX_WIDTH);
  const h = Math.max(64, Math.round((w * project.ratio.h) / project.ratio.w));
  return { w, h };
});

export const rects = computed<Rect[]>(() =>
  computeRects(template.value, canvasSize.value.w, canvasSize.value.h, project.insets, project.gap),
);

export const imageMap = computed(() => new Map(images.value.map((i) => [i.id, i])));

export const style = computed<StyleState>(() => ({
  gap: project.gap,
  insets: project.insets,
  radius: project.radius,
  background: project.background,
  backgroundImageId: project.backgroundImageId,
}));

export const filledCount = computed(() => project.cells.filter((c) => c.imageId).length);

function clampInt(v: number, min: number, max: number): number {
  const n = Math.round(Number(v) || 0);
  return Math.max(min, Math.min(max, n));
}

/* -------------------------------- 格子同步 ------------------------------- */

function syncCells(): void {
  const n = template.value.cells.length;
  while (project.cells.length < n) project.cells.push(emptyCell());
  if (project.cells.length > n) project.cells.length = n;
  if (selectedCell.value !== null && selectedCell.value >= n) selectedCell.value = n - 1;
  if (selectedCell.value === null && n > 0) selectedCell.value = 0;
}

export function setTemplate(id: string): void {
  project.templateId = id;
  syncCells();
  reflowImages();
  bump();
  scheduleSave();
}

export function setCustomGrid(cols: number, rows: number): void {
  const g = normalizeGrid(cols, rows);
  project.customCols = g.cols;
  project.customRows = g.rows;
  project.templateId = `custom-${project.customCols}x${project.customRows}`;
  syncCells();
  reflowImages();
  bump();
  scheduleSave();
}

/** 布局变化后，把已在用的图片按顺序重新铺满（避免大片空格） */
function reflowImages(): void {
  const used = new Set<string>();
  for (const c of project.cells) {
    if (c.imageId && imageMap.value.has(c.imageId)) used.add(c.imageId);
    else c.imageId = null;
  }
  const pool = images.value.map((i) => i.id);
  if (!pool.length) return;
  let cursor = 0;
  for (const c of project.cells) {
    if (c.imageId) continue;
    // 优先用还没上场的图，用完就从池子里循环取
    while (cursor < pool.length && used.has(pool[cursor]!)) cursor++;
    const next = cursor < pool.length ? pool[cursor]! : pool[(cursor + 1) % pool.length]!;
    c.imageId = next;
    used.add(next);
    cursor++;
  }
}

/* --------------------------------- 图片池 -------------------------------- */

export async function addImage(image: SourceImage): Promise<void> {
  images.value = [...images.value, image];
  project.imageIds = images.value.map((i) => i.id);
  project.imageMeta = images.value.map((i) => ({ id: i.id, name: i.name }));
  await idbSet(imageKey(image.id), image.blob);
  const target = project.cells.findIndex((c) => !c.imageId);
  const idx = target >= 0 ? target : 0;
  if (project.cells[idx]) {
    project.cells[idx]!.imageId = image.id;
    resetCellView(idx);
  }
  bump();
  scheduleSave();
}

export async function addFiles(files: Iterable<File>): Promise<void> {
  const list = [...files].filter((f) => f.type.startsWith('image/'));
  if (!list.length) return;
  busy.loading = true;
  let added = 0;
  for (const file of list) {
    try {
      await addImage(await fromFile(file));
      added++;
    } catch {
      notify(`「${file.name}」读不出来，已跳过`);
    }
  }
  busy.loading = false;
  if (added) notify(`已添加 ${added} 张图片`);
}

export async function addSample(sampleId: string): Promise<void> {
  const def = SAMPLES.find((s) => s.id === sampleId) ?? SAMPLES[0]!;
  busy.loading = true;
  try {
    await addImage(await fromCanvas(renderSamplePhoto(def.id), def.name));
  } finally {
    busy.loading = false;
  }
}

export async function loadAllSamples(): Promise<void> {
  busy.loading = true;
  try {
    for (const s of SAMPLES) await addImage(await fromCanvas(renderSamplePhoto(s.id), s.name));
  } finally {
    busy.loading = false;
  }
  notify('已载入示例图，直接拖动即可换位');
}

export function removeImage(id: string): void {
  images.value = images.value.filter((i) => i.id !== id);
  project.imageIds = images.value.map((i) => i.id);
  project.imageMeta = images.value.map((i) => ({ id: i.id, name: i.name }));
  for (const c of project.cells) {
    if (c.imageId === id) c.imageId = null;
  }
  if (project.backgroundImageId === id) project.backgroundImageId = null;
  if (selectedSource.value === id) selectedSource.value = null;
  void idbDel(imageKey(id));
  bump();
  scheduleSave();
}

export function clearAllImages(): void {
  for (const img of images.value) void idbDel(imageKey(img.id));
  images.value = [];
  project.imageIds = [];
  project.imageMeta = [];
  project.backgroundImageId = null;
  selectedSource.value = null;
  for (const c of project.cells) c.imageId = null;
  bump();
  scheduleSave();
  notify('已清空，重新添加图片即可');
}

/* -------------------------------- 格子操作 ------------------------------- */

export function selectCell(index: number | null): void {
  selectedCell.value = index;
  bump();
}

export function assignToCell(index: number, imageId: string): void {
  const cell = project.cells[index];
  if (!cell) return;
  cell.imageId = imageId;
  resetCellView(index);
  selectedCell.value = index;
  bump();
  scheduleSave();
}

/** 点选图片后点格子：若该图已在别的格子，则两格互换（更像"拼图工具"的直觉） */
export function placeImage(imageId: string, index: number): void {
  const existing = project.cells.findIndex((c) => c.imageId === imageId);
  const cell = project.cells[index];
  if (!cell) return;
  if (existing >= 0 && existing !== index) {
    const tmp = cell.imageId;
    project.cells[existing]!.imageId = tmp;
    cell.imageId = imageId;
    resetCellView(existing);
    resetCellView(index);
  } else {
    assignToCell(index, imageId);
  }
  bump();
  scheduleSave();
}

/** 在该格循环切换图片池里的下一张 */
export function cycleCellImage(index: number): void {
  const cell = project.cells[index];
  const pool = images.value;
  if (!cell || !pool.length) return;
  const at = pool.findIndex((i) => i.id === cell.imageId);
  const next = pool[(at + 1) % pool.length]!;
  placeImage(next.id, index);
}

/** 只清空格子，保留图片池 */
export function clearCells(): void {
  for (const c of project.cells) c.imageId = null;
  bump();
  scheduleSave();
  notify('已清空格子');
}

export function clearCell(index: number): void {
  const cell = project.cells[index];
  if (!cell) return;
  cell.imageId = null;
  bump();
  scheduleSave();
}

export function resetCellView(index: number): void {
  const cell = project.cells[index];
  if (!cell) return;
  cell.panX = 0;
  cell.panY = 0;
  cell.zoom = 1;
  bump();
  scheduleSave();
}

export function setCellZoom(index: number, zoom: number): void {
  const cell = project.cells[index];
  if (!cell) return;
  cell.zoom = clamp(zoom, 1, 4);
  bump();
  scheduleSave();
}

export function toggleCellFit(index: number): void {
  const cell = project.cells[index];
  if (!cell) return;
  cell.fit = cell.fit === 'cover' ? 'contain' : 'cover';
  cell.panX = 0;
  cell.panY = 0;
  bump();
  scheduleSave();
}

/** 按像素平移某格的取景（正交方向键 / 拖拽共用） */
export function panCell(index: number, dxPx: number, dyPx: number): void {
  const cell = project.cells[index];
  const rect = rects.value[index];
  const img = cell?.imageId ? imageMap.value.get(cell.imageId) : undefined;
  if (!cell || !rect || !img) return;
  const tr = imageTransform(cell, rect, img);
  if (tr.maxPanX > 0.5) cell.panX = clamp(cell.panX + dxPx / tr.maxPanX, -1, 1);
  if (tr.maxPanY > 0.5) cell.panY = clamp(cell.panY + dyPx / tr.maxPanY, -1, 1);
  bump();
  scheduleSave();
}

export function randomize(): void {
  const pool = images.value.map((i) => i.id);
  if (!pool.length) {
    notify('先添加几张图片');
    return;
  }
  // Fisher–Yates
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  project.cells.forEach((cell, i) => {
    cell.imageId = pool[i % pool.length]!;
    cell.panX = Math.random() * 1.2 - 0.6;
    cell.panY = Math.random() * 1.2 - 0.6;
    cell.zoom = 1;
  });
  bump();
  scheduleSave();
  notify('已随机填充');
}

/* -------------------------------- 画布设置 ------------------------------- */

export function setRatio(w: number, h: number): void {
  project.ratio = { w: Math.max(1, w), h: Math.max(1, h) };
  bump();
  scheduleSave();
}

export function setOutputWidth(width: number): void {
  project.outputWidth = clampInt(width, MIN_WIDTH, MAX_WIDTH);
  bump();
  scheduleSave();
}

/* --------------------------------- 导出 ---------------------------------- */

export function buildExportCanvas(flatten = false): HTMLCanvasElement {
  const { w, h } = canvasSize.value;
  return composeToCanvas({
    canvasW: w,
    canvasH: h,
    rects: rects.value,
    cells: project.cells,
    images: imageMap.value,
    style: style.value,
    watermark: project.watermark,
    flatten,
  });
}

function exportName(format: ExportFormat): string {
  const ext = format === 'png' ? 'png' : 'jpg';
  const prefix = (project.filenamePrefix || 'tessera').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 40) || 'tessera';
  return `${prefix}-${template.value.id}-${timestampName('').replace(/^-/, '')}.${ext}`;
}

export async function exportImage(format: ExportFormat, quality: number): Promise<void> {
  if (!filledCount.value) {
    notify('至少放一张图片再导出');
    return;
  }
  busy.exporting = true;
  try {
    const cv = buildExportCanvas(format === 'jpeg');
    const blob = await canvasToBlob(cv, format, quality);
    downloadBlob(blob, exportName(format));
    notify(`已导出 ${canvasSize.value.w}×${canvasSize.value.h} · ${(blob.size / 1024).toFixed(0)} KB`);
  } catch (err) {
    notify(err instanceof Error ? err.message : '导出失败');
  } finally {
    busy.exporting = false;
  }
}

export async function copyToClipboard(): Promise<void> {
  if (!filledCount.value) {
    notify('至少放一张图片再复制');
    return;
  }
  try {
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
      throw new Error('当前浏览器/环境不支持写剪贴板（需要 HTTPS 或 localhost）');
    }
    const blob = await canvasToBlob(buildExportCanvas(), 'png', 1);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    notify('已复制到剪贴板');
  } catch (err) {
    notify(err instanceof Error ? err.message : '复制失败');
  }
}

/* -------------------------------- 存档/恢复 ------------------------------ */

let saveTimer: number | null = null;

export function scheduleSave(immediate = false): void {
  if (saveTimer) window.clearTimeout(saveTimer);
  if (immediate) {
    void saveNow();
    return;
  }
  saveTimer = window.setTimeout(() => void saveNow(), 600);
}

async function saveNow(): Promise<void> {
  const payload: ProjectState = {
    ...project,
    cells: project.cells.map((c) => ({ ...c })),
    insets: { ...project.insets },
    ratio: { ...project.ratio },
    watermark: { ...project.watermark },
    imageIds: images.value.map((i) => i.id),
    imageMeta: images.value.map((i) => ({ id: i.id, name: i.name })),
  };
  await idbSet(PROJECT_KEY, payload);
  await idbSet(IMAGE_LIST_KEY, images.value.map((i) => i.id));
}

export async function resetProject(): Promise<void> {
  project.templateId = '2x2';
  project.customCols = 2;
  project.customRows = 2;
  project.ratio = { w: 4, h: 3 };
  project.outputWidth = DEFAULT_WIDTH;
  project.gap = 14;
  project.insets = { top: 14, right: 14, bottom: 14, left: 14 };
  project.radius = 10;
  project.background = '#0b1020';
  project.backgroundImageId = null;
  project.watermark = { enabled: false, text: 'Tessera', size: 26, opacity: 0.16, angle: -28, density: 'medium', color: '#ffffff' };
  project.cells = [];
  project.filenamePrefix = 'tessera';
  await clearAllImages();
  syncCells();
  reflowImages();
  bump();
  scheduleSave(true);
  notify('已重置');
}

export async function init(): Promise<void> {
  // 任何状态变化都自动落盘（600ms 防抖）；saveNow 只写快照，不会回写 project，无循环
  watch(project, () => scheduleSave(), { deep: true });
  window.addEventListener('pagehide', () => void saveNow());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void saveNow();
  });

  const saved = await idbGet<ProjectState>(PROJECT_KEY);
  if (saved?.v === 2) {
    await restore(saved);
    if (images.value.length) {
      notify('已恢复上次的作品');
      return;
    }
  }
  // 首次进入：给一套示例图 + 默认 2×2，马上能看出效果
  project.templateId = '2x2';
  syncCells();
  await loadAllSamples();
  scheduleSave(true);
}

async function restore(saved: ProjectState): Promise<void> {
  Object.assign(project, {
    ...saved,
    cells: saved.cells.map((c) => ({ ...emptyCell(), ...c })),
    insets: { ...saved.insets },
    ratio: { ...saved.ratio },
    watermark: { ...saved.watermark },
  });

  const meta = saved.imageMeta?.length
    ? saved.imageMeta
    : (saved.imageIds ?? []).map((id) => ({ id, name: '' }));
  const loaded: SourceImage[] = [];
  for (const item of meta) {
    const blob = await idbGet<Blob>(imageKey(item.id));
    if (!blob) continue;
    try {
      const name = item.name?.trim() || `图片 ${loaded.length + 1}`;
      loaded.push(await fromBlob(blob, name, item.id));
    } catch {
      /* 单张失败不影响整体 */
    }
  }
  images.value = loaded;
  project.imageIds = loaded.map((i) => i.id);
  syncCells();
  bump();
}

/** 供 UI 显示"该格取景是否被调整过" */
export function cellAdjusted(index: number): boolean {
  const c = project.cells[index];
  if (!c) return false;
  return Math.abs(c.panX) > 0.005 || Math.abs(c.panY) > 0.005 || c.zoom > 1.005 || c.fit !== 'cover';
}

export { makeThumb };
