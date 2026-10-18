<script setup lang="ts">
/**
 * 预览舞台：把合成结果按"适应窗口"的比例画出来，并处理格子的选中 / 拖拽取景 /
 * 滚轮缩放 / 从左侧图片列表拖入格子。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { drawComposition, clamp } from '../core/compose';
import {
  bump,
  canvasSize,
  imageMap,
  panCell,
  placeImage,
  project,
  rects,
  revision,
  selectCell,
  selectedCell,
  selectedSource,
  setCellZoom,
  notify,
} from '../core/store';

const wrapRef = ref<HTMLDivElement | null>(null);
const canvasRef = ref<HTMLCanvasElement | null>(null);
const hover = ref<number | null>(null);

let ctx: CanvasRenderingContext2D | null = null;
let raf = 0;
let needsDraw = true;
let dpr = 1;
let viewW = 0;
let viewH = 0;

const fit = ref({ scale: 1, x: 0, y: 0 });

const drag = {
  on: false,
  pointerId: -1,
  cell: -1,
  lastX: 0,
  lastY: 0,
  moved: false,
};
const pointers = new Map<number, { x: number; y: number }>();
let pinch: { dist: number; zoom: number; cell: number } | null = null;

const stageLabel = computed(() => `${canvasSize.value.w} × ${canvasSize.value.h} px`);
const usedCount = computed(() => project.cells.filter((c) => c.imageId).length);

function requestDraw(): void {
  needsDraw = true;
}

function computeFit(): void {
  const { w, h } = canvasSize.value;
  const pad = 28;
  const availW = Math.max(40, viewW - pad * 2);
  const availH = Math.max(40, viewH - pad * 2);
  const scale = Math.min(availW / w, availH / h);
  fit.value = { scale, x: (viewW - w * scale) / 2, y: (viewH - h * scale) / 2 };
}

function resize(): void {
  const wrap = wrapRef.value;
  const canvas = canvasRef.value;
  if (!wrap || !canvas) return;
  const rect = wrap.getBoundingClientRect();
  viewW = Math.max(1, Math.floor(rect.width));
  viewH = Math.max(1, Math.floor(rect.height));
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.floor(viewW * dpr);
  canvas.height = Math.floor(viewH * dpr);
  canvas.style.width = `${viewW}px`;
  canvas.style.height = `${viewH}px`;
  if (!ctx) ctx = canvas.getContext('2d', { alpha: false });
  computeFit();
  requestDraw();
}

function draw(): void {
  const canvas = canvasRef.value;
  if (!canvas || !ctx) return;
  const { w, h } = canvasSize.value;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#06090f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 画布投影
  const { scale, x, y } = fit.value;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(x, y, w * scale, h * scale);
  ctx.restore();

  ctx.save();
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * x, dpr * y);
  drawComposition(ctx, {
    canvasW: w,
    canvasH: h,
    rects: rects.value,
    cells: project.cells,
    images: imageMap.value,
    style: {
      gap: project.gap,
      insets: project.insets,
      radius: project.radius,
      background: project.background,
      backgroundImageId: project.backgroundImageId,
    },
    watermark: project.watermark,
    preview: true,
    selected: selectedCell.value,
    hover: hover.value,
  });
  ctx.restore();
}

function frame(): void {
  raf = requestAnimationFrame(frame);
  if (!needsDraw) return;
  needsDraw = false;
  draw();
}

/* -------------------------------- 交互映射 ------------------------------- */

function toStage(e: { clientX: number; clientY: number }): { x: number; y: number } {
  const rect = canvasRef.value!.getBoundingClientRect();
  return { x: e.clientX - rect.left, y: e.clientY - rect.top };
}

/** 屏幕坐标 → 画布坐标 */
function toCanvas(p: { x: number; y: number }): { x: number; y: number } {
  const { scale, x, y } = fit.value;
  return { x: (p.x - x) / scale, y: (p.y - y) / scale };
}

function cellAt(p: { x: number; y: number }): number {
  const c = toCanvas(p);
  const list = rects.value;
  for (let i = list.length - 1; i >= 0; i--) {
    const r = list[i]!;
    if (c.x >= r.x && c.y >= r.y && c.x <= r.x + r.w && c.y <= r.y + r.h) return i;
  }
  return -1;
}

function onDown(e: PointerEvent): void {
  const p = toStage(e);
  pointers.set(e.pointerId, p);
  canvasRef.value?.setPointerCapture(e.pointerId);

  const idx = cellAt(p);
  if (pointers.size === 2 && idx >= 0) {
    const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
    const cell = project.cells[idx];
    pinch = {
      dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      zoom: cell?.zoom ?? 1,
      cell: idx,
    };
    drag.on = false;
    return;
  }
  if (pointers.size > 1) return;

  if (idx < 0) {
    selectCell(null);
    requestDraw();
    return;
  }

  selectCell(idx);
  const cell = project.cells[idx];
  if (cell?.imageId) {
    drag.on = true;
    drag.pointerId = e.pointerId;
    drag.cell = idx;
    drag.lastX = p.x;
    drag.lastY = p.y;
    drag.moved = false;
  }
  requestDraw();
}

function onMove(e: PointerEvent): void {
  const p = toStage(e);
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, p);

  if (pinch && pointers.size >= 2) {
    const [a, b] = [...pointers.values()] as [{ x: number; y: number }, { x: number; y: number }];
    const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    setCellZoom(pinch.cell, pinch.zoom * (dist / pinch.dist));
    requestDraw();
    return;
  }

  if (drag.on && e.pointerId === drag.pointerId) {
    const scale = fit.value.scale;
    const dx = (p.x - drag.lastX) / scale;
    const dy = (p.y - drag.lastY) / scale;
    drag.lastX = p.x;
    drag.lastY = p.y;
    if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) drag.moved = true;
    // 图片跟手：向右拖 = 取景右移（panX += dx）
    panCell(drag.cell, dx, dy);
    requestDraw();
    return;
  }

  const idx = cellAt(p);
  if (idx !== hover.value) {
    hover.value = idx >= 0 ? idx : null;
    requestDraw();
  }
}

function onUp(e: PointerEvent): void {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) pinch = null;
  if (drag.on && e.pointerId === drag.pointerId) {
    drag.on = false;
    if (!drag.moved) {
      // 单击：若左侧选中了某张图，则落到这一格（已在该格则无动作）
      const src = selectedSource.value;
      if (src && drag.cell >= 0) {
        placeImage(src, drag.cell);
        requestDraw();
      }
    }
  }
}

function onWheel(e: WheelEvent): void {
  const p = toStage(e);
  const idx = cellAt(p);
  if (idx < 0) return;
  const cell = project.cells[idx];
  if (!cell?.imageId) return;
  const factor = Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.06 : 0.0018));
  setCellZoom(idx, clamp((cell.zoom || 1) * factor, 1, 4));
  selectCell(idx);
  requestDraw();
}

function onDoubleClick(e: MouseEvent): void {
  const idx = cellAt(toStage(e));
  if (idx >= 0) {
    const cell = project.cells[idx];
    if (cell) {
      cell.panX = 0;
      cell.panY = 0;
      cell.zoom = 1;
      bump();
      requestDraw();
      notify(`第 ${idx + 1} 格取景已复位`);
    }
  }
}

/* ------------------------------ 从列表拖入格子 ----------------------------- */

function onDragOver(e: DragEvent): void {
  if (!e.dataTransfer) return;
  const has = e.dataTransfer.types.includes('application/x-tessera-image');
  if (!has) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
  const idx = cellAt(toStage(e));
  if (idx !== hover.value) {
    hover.value = idx >= 0 ? idx : null;
    requestDraw();
  }
}

function onDrop(e: DragEvent): void {
  const id = e.dataTransfer?.getData('application/x-tessera-image');
  if (!id) return;
  e.preventDefault();
  const idx = cellAt(toStage(e));
  if (idx >= 0) {
    placeImage(id, idx);
    notify(`已放入第 ${idx + 1} 格`);
  }
  hover.value = null;
  requestDraw();
}

/* -------------------------------- 生命周期 ------------------------------- */

let observer: ResizeObserver | null = null;

onMounted(() => {
  resize();
  observer = new ResizeObserver(() => {
    resize();
    requestDraw();
  });
  if (wrapRef.value) observer.observe(wrapRef.value);
  raf = requestAnimationFrame(frame);
  window.addEventListener('pointerup', onUp);

  if (import.meta.env.DEV) {
    void import('../core/store').then((store) => {
      (window as unknown as Record<string, unknown>).__tessera = { ...store, stageFit: fit };
    });
  }
});

onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  observer?.disconnect();
  window.removeEventListener('pointerup', onUp);
});

watch(revision, () => {
  computeFit();
  requestDraw();
});
watch([viewW, viewH], () => requestDraw());
</script>

<template>
  <div class="relative flex min-h-0 flex-1 flex-col">
    <div ref="wrapRef" class="relative min-h-0 flex-1 overflow-hidden">
      <canvas
        ref="canvasRef"
        class="block h-full w-full touch-none select-none"
        :class="hover !== null && drag.on ? 'cursor-grabbing' : hover !== null ? 'cursor-grab' : 'cursor-default'"
        @pointerdown="onDown"
        @pointermove="onMove"
        @pointerup="onUp"
        @pointercancel="onUp"
        @pointerleave="hover = null; requestDraw()"
        @wheel.prevent="onWheel"
        @dblclick="onDoubleClick"
        @dragover="onDragOver"
        @drop="onDrop"
        @contextmenu.prevent
      />
    </div>
    <div class="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2">
      <span class="rounded-full border border-white/10 bg-abyss-950/70 px-3 py-1 text-[11px] tabular-nums text-slate-400 backdrop-blur">
        {{ stageLabel }} · {{ usedCount }}/{{ project.cells.length }} 格已放图
      </span>
    </div>
  </div>
</template>
