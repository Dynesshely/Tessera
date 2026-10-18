<script setup lang="ts">
/**
 * 画布交互：拾取拼块 → 拖动整组 → 吸附/拼合；空白处拖动平移；滚轮/双指缩放。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { drawScene, screenToWorld, type Camera } from '../core/render';
import {
  bump,
  countMove,
  getPuzzle,
  markFirstMove,
  onPieceSettled,
  revision,
  settings,
  snapDistance,
  ui,
} from '../core/store';
import { playPick, playSnap, unlockAudio } from '../core/sfx';

const wrapRef = ref<HTMLDivElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);

let ctx: CanvasRenderingContext2D | null = null;
let vw = 0;
let vh = 0;
let dpr = 1;
let raf = 0;
let needsDraw = true;
let lastPuzzle: unknown = null;

const cam: Camera = { scale: 1, x: 0, y: 0 };
const hoverGroup = ref<number | null>(null);
const activeGroup = ref<number | null>(null);
const dragging = ref(false);
const panning = ref(false);

const drag = {
  on: false,
  pointerId: -1,
  gid: -1,
  anchorX: 0,
  anchorY: 0,
  startDx: 0,
  startDy: 0,
  snapped: false,
};
const pan = { on: false, pointerId: -1, sx: 0, sy: 0, camX: 0, camY: 0 };
const pointers = new Map<number, { x: number; y: number }>();
let pinch: { dist: number; midX: number; midY: number; scale: number; camX: number; camY: number } | null = null;

const cursorClass = computed(() => {
  if (dragging.value) return 'cursor-grabbing';
  if (panning.value) return 'cursor-grabbing';
  if (hoverGroup.value !== null) return 'cursor-grab';
  return 'cursor-default';
});

/* ------------------------------- 相机与绘制 ------------------------------- */

function requestDraw(): void {
  needsDraw = true;
}

function localPoint(e: { clientX: number; clientY: number }): { x: number; y: number } {
  const rect = canvasRef.value!.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

function resize(): void {
  const wrap = wrapRef.value;
  const canvas = canvasRef.value;
  if (!wrap || !canvas) return;
  const rect = wrap.getBoundingClientRect();
  const nw = Math.max(1, Math.floor(rect.width));
  const nh = Math.max(1, Math.floor(rect.height));
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  // 保持视图中心不动
  cam.x += (nw - vw) / 2;
  cam.y += (nh - vh) / 2;
  vw = nw;
  vh = nh;
  canvas.width = Math.floor(nw * dpr);
  canvas.height = Math.floor(nh * dpr);
  canvas.style.width = `${nw}px`;
  canvas.style.height = `${nh}px`;
  if (!ctx) ctx = canvas.getContext('2d', { alpha: false });
  requestDraw();
}

function fit(): void {
  const puzzle = getPuzzle();
  if (!puzzle || !vw || !vh) return;
  const b = puzzle.viewBounds(0.32);
  const scale = Math.min(vw / b.w, vh / b.h) * 0.96;
  cam.scale = scale;
  cam.x = vw / 2 - (b.x + b.w / 2) * scale;
  cam.y = vh / 2 - (b.y + b.h / 2) * scale;
  requestDraw();
}

function zoomAt(sx: number, sy: number, factor: number): void {
  const next = Math.min(6, Math.max(0.06, cam.scale * factor));
  const k = next / cam.scale;
  cam.x = sx - (sx - cam.x) * k;
  cam.y = sy - (sy - cam.y) * k;
  cam.scale = next;
  requestDraw();
}

function zoomBy(factor: number): void {
  zoomAt(vw / 2, vh / 2, factor);
}

function draw(): void {
  const canvas = canvasRef.value;
  const puzzle = getPuzzle();
  if (!canvas || !ctx || !puzzle) return;
  const hoverHome = (() => {
    if (hoverGroup.value === null || dragging.value) return null;
    for (const p of puzzle.pieces) if (p.group === hoverGroup.value) return p;
    return null;
  })();
  drawScene(canvas, ctx, puzzle, cam, {
    width: vw,
    height: vh,
    dpr,
    showGhost: settings.showGhost,
    showGrid: settings.showGrid,
    peek: ui.peek,
    solved: ui.status === 'solved',
    hoverGroup: hoverGroup.value,
    hoverHome: hoverHome ? { x: hoverHome.home.x, y: hoverHome.home.y, w: hoverHome.bbox.w, h: hoverHome.bbox.h } : null,
    activeGroup: activeGroup.value,
    dragging: dragging.value,
  });
}

function frame(): void {
  raf = requestAnimationFrame(frame);
  if (!needsDraw) return;
  needsDraw = false;
  draw();
}

/* --------------------------------- 交互 ---------------------------------- */

function beginDrag(e: PointerEvent, gid: number): void {
  const puzzle = getPuzzle()!;
  const w = screenToWorld(cam, localPoint(e).x, localPoint(e).y);
  const delta = puzzle.groupDelta(gid);
  drag.on = true;
  drag.pointerId = e.pointerId;
  drag.gid = gid;
  drag.anchorX = w.x;
  drag.anchorY = w.y;
  drag.startDx = delta.x;
  drag.startDy = delta.y;
  drag.snapped = false;
  dragging.value = true;
  activeGroup.value = gid;
  markFirstMove();
  playPick();
}

function endDrag(): void {
  if (!drag.on) return;
  drag.on = false;
  dragging.value = false;
  activeGroup.value = null;
  countMove();
  onPieceSettled();
}

function onDown(e: PointerEvent): void {
  const canvas = canvasRef.value;
  const puzzle = getPuzzle();
  if (!canvas || !puzzle) return;
  unlockAudio();
  const p = localPoint(e);
  pointers.set(e.pointerId, p);
  canvas.setPointerCapture(e.pointerId);

  if (pointers.size === 2) {
    // 双指：放弃拖动，进入缩放/平移
    endDrag();
    pan.on = false;
    const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
    pinch = {
      dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
      scale: cam.scale,
      camX: cam.x,
      camY: cam.y,
    };
    return;
  }
  if (pointers.size > 2) return;

  const w = screenToWorld(cam, p.x, p.y);
  const hit = puzzle.hitTest(w.x, w.y);
  if (hit) {
    puzzle.bringToFront(hit.group);
    hoverGroup.value = hit.group;
    beginDrag(e, hit.group);
  } else {
    pan.on = true;
    pan.pointerId = e.pointerId;
    pan.sx = p.x;
    pan.sy = p.y;
    pan.camX = cam.x;
    pan.camY = cam.y;
    panning.value = true;
  }
  requestDraw();
}

function onMove(e: PointerEvent): void {
  const puzzle = getPuzzle();
  if (!puzzle) return;
  const p = localPoint(e);
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);

  if (pinch && pointers.size >= 2) {
    const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
    const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    const midX = (a.x + b.x) / 2;
    const midY = (a.y + b.y) / 2;
    const factor = dist / pinch.dist;
    const next = Math.min(6, Math.max(0.06, pinch.scale * factor));
    const k = next / pinch.scale;
    cam.scale = next;
    cam.x = midX - (pinch.midX - pinch.camX) * k;
    cam.y = midY - (pinch.midY - pinch.camY) * k;
    requestDraw();
    return;
  }

  if (drag.on && e.pointerId === drag.pointerId) {
    const w = screenToWorld(cam, p.x, p.y);
    const dx = drag.startDx + (w.x - drag.anchorX);
    const dy = drag.startDy + (w.y - drag.anchorY);
    const out = puzzle.dragGroupTo(drag.gid, dx, dy, snapDistance(), settings.boardSnap);
    if (out.snapped) {
      if (!drag.snapped) {
        playSnap();
        drag.snapped = true;
        // 只在"刚吸附"的瞬间重锚：让拼块贴在吸附点上，继续拖也能自然脱离
        const delta = puzzle.groupDelta(drag.gid);
        drag.startDx = delta.x;
        drag.startDy = delta.y;
        drag.anchorX = w.x;
        drag.anchorY = w.y;
      }
    } else {
      drag.snapped = false;
    }
    requestDraw();
    return;
  }

  if (pan.on && e.pointerId === pan.pointerId) {
    cam.x = pan.camX + (p.x - pan.sx);
    cam.y = pan.camY + (p.y - pan.sy);
    requestDraw();
    return;
  }

  // 悬停高亮
  const w = screenToWorld(cam, p.x, p.y);
  const hit = puzzle.hitTest(w.x, w.y);
  const gid = hit?.group ?? null;
  if (gid !== hoverGroup.value) {
    hoverGroup.value = gid;
    requestDraw();
  }
}

function onUp(e: PointerEvent): void {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (drag.on && e.pointerId === drag.pointerId) endDrag();
  if (pan.on && e.pointerId === pan.pointerId) {
    pan.on = false;
    panning.value = false;
    requestDraw();
  }
}

function onLeave(): void {
  if (hoverGroup.value !== null && !drag.on) {
    hoverGroup.value = null;
    requestDraw();
  }
}

function onWheel(e: WheelEvent): void {
  const p = localPoint(e);
  const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0016));
  zoomAt(p.x, p.y, factor);
}

/* -------------------------------- 生命周期 ------------------------------- */

let observer: ResizeObserver | null = null;

onMounted(() => {
  resize();
  fit();
  observer = new ResizeObserver(() => {
    resize();
    requestDraw();
  });
  if (wrapRef.value) observer.observe(wrapRef.value);
  raf = requestAnimationFrame(frame);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  // 开发期调试钩子（生产构建会被摇掉）：便于自动化脚本定位拼块与改参数
  if (import.meta.env.DEV) {
    void import('../core/store').then((store) => {
      (window as unknown as Record<string, unknown>).__tessera = { ...store, cam, fit, zoomBy };
    });
  }
});

onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  observer?.disconnect();
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('keyup', onKeyUp);
});

watch(revision, () => {
  const puzzle = getPuzzle();
  if (puzzle && puzzle !== lastPuzzle) {
    lastPuzzle = puzzle;
    hoverGroup.value = null;
    fit();
  }
  requestDraw();
});

function onKeyDown(e: KeyboardEvent): void {
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (e.code === 'Space' && !e.repeat) {
    e.preventDefault();
    ui.peek = true;
    bump();
  } else if (e.key === 'f' || e.key === 'F') {
    fit();
  } else if (e.key === '=' || e.key === '+') {
    zoomBy(1.25);
  } else if (e.key === '-' || e.key === '_') {
    zoomBy(0.8);
  }
}

function onKeyUp(e: KeyboardEvent): void {
  if (e.code === 'Space') {
    ui.peek = false;
    bump();
  }
}

defineExpose({ fit, zoomBy });
</script>

<template>
  <div ref="wrapRef" class="absolute inset-0">
    <canvas
      ref="canvasRef"
      class="block h-full w-full touch-none select-none"
      :class="cursorClass"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onUp"
      @pointerleave="onLeave"
      @wheel.prevent="onWheel"
      @dblclick="fit"
      @contextmenu.prevent
    />
  </div>
</template>
