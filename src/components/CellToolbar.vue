<script setup lang="ts">
import { computed } from 'vue';
import {
  cellAdjusted,
  clearCell,
  cycleCellImage,
  imageMap,
  images,
  project,
  resetCellView,
  selectCell,
  selectedCell,
  setCellZoom,
  toggleCellFit,
} from '../core/store';

const idx = computed(() => selectedCell.value);
const cell = computed(() => (idx.value === null ? null : (project.cells[idx.value] ?? null)));
const img = computed(() => (cell.value?.imageId ? imageMap.value.get(cell.value.imageId) : undefined));

function zoom(delta: number): void {
  if (idx.value === null || !cell.value) return;
  const next = cell.value.zoom * (delta > 0 ? 1.15 : 1 / 1.15);
  setCellZoom(idx.value, next);
}
</script>

<template>
  <Transition
    enter-active-class="transition duration-200 ease-out"
    enter-from-class="opacity-0 translate-y-2"
    enter-to-class="opacity-100 translate-y-0"
    leave-active-class="transition duration-150 ease-in"
    leave-from-class="opacity-100"
    leave-to-class="opacity-0 translate-y-2"
  >
    <div
      v-if="idx !== null && cell"
      class="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-3"
    >
      <div class="panel pointer-events-auto flex max-w-full flex-wrap items-center gap-2 px-3 py-2">
        <span class="rounded-lg bg-white/10 px-2 py-1 text-[11px] font-semibold text-amber-200">
          第 {{ idx + 1 }} 格
        </span>

        <template v-if="img">
          <span class="hidden max-w-[8rem] truncate text-[11px] text-slate-400 sm:block">{{ img.name }}</span>
          <span class="flex items-center gap-1">
            <button class="btn btn-icon h-7 w-7" title="缩小" @click="zoom(-1)">−</button>
            <span class="w-10 text-center text-[11px] tabular-nums text-slate-300">{{ Math.round(cell.zoom * 100) }}%</span>
            <button class="btn btn-icon h-7 w-7" title="放大" @click="zoom(1)">+</button>
          </span>
          <button class="chip" :class="{ 'chip-on': cell.fit === 'contain' }" title="铺满 / 完整显示" @click="toggleCellFit(idx)">
            {{ cell.fit === 'cover' ? '铺满' : '完整' }}
          </button>
          <button class="chip" title="换图片池里的下一张" @click="cycleCellImage(idx)">换一张</button>
          <button class="chip" :disabled="!cellAdjusted(idx)" title="复位取景" @click="resetCellView(idx)">复位</button>
          <button class="chip" title="清空这一格" @click="clearCell(idx)">清空</button>
          <span class="hidden text-[10px] text-slate-500 lg:block">拖动画面可移动取景 · 滚轮缩放 · 双击复位</span>
        </template>

        <template v-else>
          <span class="text-[11px] text-slate-400">
            {{ images.length ? '从左侧点选一张图片，再点这里放入（或直接拖进来）' : '先添加图片' }}
          </span>
        </template>

        <button class="btn btn-icon h-7 w-7" title="取消选中" @click="selectCell(null)">
          <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      </div>
    </div>
  </Transition>
</template>
