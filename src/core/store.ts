/**
 * 应用状态（单例）。把「设置（localStorage）」「存档（IndexedDB）」「拼图实例」串起来。
 */
import { reactive, ref } from 'vue';
import { idbDel, idbGet, idbSet } from './db';
import { Puzzle, toWorkingCanvas, type PuzzleConfig, type PuzzleSnapshot } from './puzzle';
import { SAMPLES, renderSample } from './samples';
import { playFanfare, setSoundEnabled, unlockAudio } from './sfx';

export interface Settings {
  rows: number;
  cols: number;
  jitter: number;
  tabSize: number;
  /** 吸附强度系数（1 = 标准） */
  snap: number;
  boardSnap: boolean;
  showGhost: boolean;
  showGrid: boolean;
  sound: boolean;
}

interface SessionBlob extends PuzzleSnapshot {
  v: 1;
  kind: 'sample' | 'file';
  sampleId: string;
  label: string;
  elapsedMs: number;
  moves: number;
  savedAt: number;
}

const SETTINGS_KEY = 'tessera:settings';
const SESSION_KEY = 'tessera:session';
const IMAGE_KEY = 'tessera:image';
const LAST_SAMPLE_KEY = 'tessera:lastSample';
const LAST_KIND_KEY = 'tessera:lastKind';

export const DEFAULT_SETTINGS: Settings = {
  rows: 3,
  cols: 4,
  jitter: 0.12,
  tabSize: 0.26,
  snap: 1,
  boardSnap: true,
  showGhost: true,
  showGrid: false,
  sound: true,
};

export const settings = reactive<Settings>({ ...DEFAULT_SETTINGS });

export const ui = reactive({
  status: 'idle' as 'idle' | 'loading' | 'playing' | 'solved',
  moves: 0,
  elapsedMs: 0,
  progress: 0,
  groups: 0,
  pieces: 0,
  label: '',
  sampleId: SAMPLES[0]!.id,
  kind: 'sample' as 'sample' | 'file',
  peek: false,
  busy: false,
  toast: '',
  restored: false,
});

export const revision = ref(0);

let puzzle: Puzzle | null = null;
let started = false;
let lastTick = 0;
let saveTimer: number | null = null;
let toastTimer: number | null = null;

export function getPuzzle(): Puzzle | null {
  return puzzle;
}

export function bump(): void {
  revision.value++;
  syncStats();
}

function syncStats(): void {
  if (!puzzle) return;
  ui.groups = puzzle.groups.size;
  ui.pieces = puzzle.pieces.length;
  ui.progress = puzzle.progress;
}

export function showToast(message: string, ms = 2600): void {
  ui.toast = message;
  if (toastTimer) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    ui.toast = '';
  }, ms);
}

export function formatDuration(ms: number): string {
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/* ---------------------------------- 设置 ---------------------------------- */

export function loadSettings(): void {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) Object.assign(settings, DEFAULT_SETTINGS, JSON.parse(raw) as Partial<Settings>);
  } catch {
    /* 忽略损坏的设置 */
  }
  setSoundEnabled(settings.sound);
}

export function persistSettings(): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
  setSoundEnabled(settings.sound);
}

export function applySettings(patch: Partial<Settings>): void {
  Object.assign(settings, patch);
  persistSettings();
  bump();
}

/* --------------------------------- 计时 ---------------------------------- */

function tick(): void {
  if (!puzzle) return;
  const now = performance.now();
  if (started && ui.status === 'playing') {
    ui.elapsedMs += now - lastTick;
  }
  lastTick = now;
}

let tickTimer: number | null = null;

function startClock(): void {
  if (tickTimer !== null) return;
  lastTick = performance.now();
  tickTimer = window.setInterval(() => {
    tick();
    if (ui.status === 'playing' || ui.status === 'solved') scheduleSave();
  }, 250);
}

/* -------------------------------- 新游戏 --------------------------------- */

interface NewGameOptions {
  source: HTMLCanvasElement;
  kind: 'sample' | 'file';
  sampleId?: string;
  label: string;
  config: PuzzleConfig;
  snapshot?: PuzzleSnapshot | null;
  elapsedMs?: number;
  moves?: number;
}

function commit(options: NewGameOptions): void {
  const { source, config } = options;
  const fresh = new Puzzle(source, config);

  if (options.snapshot) {
    puzzle = Puzzle.restore(source, options.snapshot);
  } else {
    // 打散用的种子与几何种子解耦：几何可复现，散落位置每次都新鲜
    fresh.scatter((config.seed ^ 0x9e3779b9) >>> 0);
    puzzle = fresh;
  }

  ui.kind = options.kind;
  ui.sampleId = options.sampleId ?? SAMPLES[0]!.id;
  ui.label = options.label;
  ui.moves = options.moves ?? 0;
  ui.elapsedMs = options.elapsedMs ?? 0;
  ui.status = puzzle.solved ? 'solved' : 'playing';
  started = (options.moves ?? 0) > 0;
  startClock();
  bump();
  scheduleSave(true);
}

export function newGameFromSample(sampleId: string, seed = Math.floor(Math.random() * 2 ** 31)): void {
  const source = renderSample(sampleId);
  const def = SAMPLES.find((s) => s.id === sampleId) ?? SAMPLES[0]!;
  try {
    localStorage.setItem(LAST_SAMPLE_KEY, sampleId);
    localStorage.setItem(LAST_KIND_KEY, 'sample');
  } catch {
    /* ignore */
  }
  void idbDel(IMAGE_KEY);
  commit({
    source,
    kind: 'sample',
    sampleId,
    label: def.name,
    config: {
      rows: settings.rows,
      cols: settings.cols,
      jitter: settings.jitter,
      seed,
      tabSize: settings.tabSize,
    },
  });
}

export async function newGameFromFile(file: File): Promise<void> {
  ui.busy = true;
  try {
    const bitmap = await createImageBitmap(file);
    const source = toWorkingCanvas(bitmap, bitmap.width, bitmap.height);
    bitmap.close?.();
    await idbSet(IMAGE_KEY, file);
    try {
      localStorage.setItem(LAST_KIND_KEY, 'file');
    } catch {
      /* ignore */
    }
    commit({
      source,
      kind: 'file',
      label: file.name.replace(/\.[^.]+$/, '').slice(0, 24) || '我的图片',
      config: {
        rows: settings.rows,
        cols: settings.cols,
        jitter: settings.jitter,
        seed: Math.floor(Math.random() * 2 ** 31),
        tabSize: settings.tabSize,
      },
    });
    showToast(`已载入「${ui.label}」，共 ${ui.pieces} 块`);
  } catch {
    showToast('这张图片读不出来，换一张试试');
  } finally {
    ui.busy = false;
  }
}

/** 参数变了（行列/抖动/凸起）→ 用当前图片重开一局。 */
export function rebuildCurrent(): void {
  if (!puzzle) return;
  const canvas = puzzle.source;
  const base = {
    source: canvas,
    kind: ui.kind,
    sampleId: ui.sampleId,
    label: ui.label,
    config: {
      rows: settings.rows,
      cols: settings.cols,
      jitter: settings.jitter,
      seed: Math.floor(Math.random() * 2 ** 31),
      tabSize: settings.tabSize,
    },
  };
  commit(base);
  showToast(`${settings.cols} × ${settings.rows} 网格 · ${ui.pieces} 块`);
}

/** 同一张图、同一套几何，重新打散。 */
export function reshuffle(): void {
  if (!puzzle) return;
  puzzle.scatter(Math.floor(Math.random() * 2 ** 31));
  ui.moves = 0;
  ui.elapsedMs = 0;
  started = false;
  ui.status = 'playing';
  bump();
  scheduleSave(true);
  showToast('已重新打散');
}

export function autoSolve(): void {
  if (!puzzle) return;
  puzzle.autoSolve();
  ui.status = 'solved';
  bump();
  playFanfare();
  scheduleSave(true);
}

/* --------------------------------- 存档 ---------------------------------- */

export function scheduleSave(immediate = false): void {
  if (!puzzle) return;
  if (saveTimer) window.clearTimeout(saveTimer);
  if (immediate) {
    void saveNow();
    return;
  }
  saveTimer = window.setTimeout(() => void saveNow(), 700);
}

async function saveNow(): Promise<void> {
  if (!puzzle) return;
  const payload: SessionBlob = {
    v: 1,
    kind: ui.kind,
    sampleId: ui.sampleId,
    label: ui.label,
    elapsedMs: ui.elapsedMs,
    moves: ui.moves,
    savedAt: Date.now(),
    ...puzzle.serialize(),
  };
  await idbSet(SESSION_KEY, payload);
}

export async function clearSession(): Promise<void> {
  await idbDel(SESSION_KEY);
  await idbDel(IMAGE_KEY);
  showToast('本地存档已清空');
}

/** 启动：先恢复存档，没有就开一局示例图。 */
export async function init(): Promise<void> {
  loadSettings();
  // 已解锁过音频的浏览器：等首次交互再真正创建 AudioContext
  window.addEventListener('pointerdown', () => unlockAudio(), { once: true });
  window.addEventListener('pagehide', () => void saveNow());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void saveNow();
  });

  const session = await idbGet<SessionBlob>(SESSION_KEY);
  if (session?.v === 1) {
    const ok = await restore(session);
    if (ok) {
      ui.restored = true;
      showToast('已恢复上次进度 · 继续拼');
      return;
    }
  }
  const last = localStorage.getItem(LAST_SAMPLE_KEY) ?? SAMPLES[0]!.id;
  newGameFromSample(SAMPLES.some((s) => s.id === last) ? last : SAMPLES[0]!.id);
}

async function restore(session: SessionBlob): Promise<boolean> {
  try {
    let source: HTMLCanvasElement | null = null;
    if (session.kind === 'file') {
      const blob = await idbGet<Blob>(IMAGE_KEY);
      if (blob) {
        const bitmap = await createImageBitmap(blob);
        source = toWorkingCanvas(bitmap, bitmap.width, bitmap.height);
        bitmap.close?.();
      }
    } else {
      source = renderSample(session.sampleId);
    }
    if (!source) return false;
    commit({
      source,
      kind: session.kind,
      sampleId: session.sampleId,
      label: session.label,
      config: session.config,
      snapshot: {
        config: session.config,
        order: session.order,
        groups: session.groups,
      },
      elapsedMs: session.elapsedMs,
      moves: session.moves,
    });
    return true;
  } catch {
    return false;
  }
}

/* -------------------------------- 结果检查 -------------------------------- */

export function onPieceSettled(): void {
  if (!puzzle) return;
  bump();
  if (puzzle.solved && ui.status !== 'solved') {
    ui.status = 'solved';
    playFanfare();
    showToast('拼好了！', 4000);
  }
  scheduleSave();
}

export function markFirstMove(): void {
  if (!started) {
    started = true;
  }
}

export function countMove(): void {
  ui.moves++;
}

/** 吸附阈值（世界坐标）：与块大小挂钩，缩放时会由调用方按相机换算。 */
export function snapDistance(): number {
  if (!puzzle) return 40;
  const avg = Math.min(puzzle.width / puzzle.config.cols, puzzle.height / puzzle.config.rows);
  return Math.max(10, avg * 0.34 * settings.snap);
}

export function isPeeking(value: boolean): void {
  if (ui.peek !== value) {
    ui.peek = value;
    revision.value++;
  }
}
