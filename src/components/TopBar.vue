<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  addFiles,
  canvasSize,
  clearCells,
  filledCount,
  loadAllSamples,
  randomize,
  resetProject,
  template,
} from '../core/store';

const emit = defineEmits<{ (e: 'open-panel'): void; (e: 'open-export'): void }>();
const fileInput = ref<HTMLInputElement | null>(null);

const stat = computed(() => `${canvasSize.value.w}×${canvasSize.value.h} · ${template.value.cells.length} 格 · 已放 ${filledCount.value}`);

function onPick(e: Event): void {
  const el = e.target as HTMLInputElement;
  if (el.files?.length) void addFiles(el.files);
  el.value = '';
}
</script>

<template>
  <header class="flex shrink-0 flex-wrap items-center gap-2 border-b border-white/10 bg-abyss-850/70 px-3 py-2 backdrop-blur-xl">
    <span class="flex items-center gap-2.5">
      <span
        class="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-abyss-950 shadow-lg shadow-amber-500/20"
      >
        <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.9">
          <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />
        </svg>
      </span>
      <span class="leading-tight">
        <span class="block text-[15px] font-semibold tracking-wide text-white">Tessera</span>
        <span class="block text-[10px] tracking-[0.18em] text-slate-400">多图拼接 · 网格布局</span>
      </span>
    </span>

    <span class="hidden rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] tabular-nums text-slate-400 md:block">
      {{ stat }}
    </span>

    <div class="ml-auto flex items-center gap-1.5">
      <input ref="fileInput" type="file" accept="image/*" multiple class="hidden" @change="onPick" />
      <button class="btn" title="添加图片" @click="fileInput?.click()">
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.9">
          <path d="M12 5v14M5 12h14" />
        </svg>
        <span class="hidden sm:inline">添加图片</span>
      </button>
      <button class="btn" title="载入全部示例图" @click="loadAllSamples()">
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="m4 17 5-5 4.5 4.5L17 13l3 3" />
        </svg>
        <span class="hidden md:inline">示例</span>
      </button>
      <button class="btn" title="随机填充所有格子" @click="randomize()">
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7">
          <path d="M16 3h5v5M21 3 13 11M8 21H3v-5M3 21l8-8M16 21h5v-5M14 14l7 7M3 3l6 6" />
        </svg>
        <span class="hidden md:inline">随机</span>
      </button>
      <button class="btn" title="清空格子（保留图片）" @click="clearCells()">
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7">
          <path d="M4 4h16v16H4z" />
          <path d="m8 8 8 8M16 8l-8 8" />
        </svg>
        <span class="hidden lg:inline">清空</span>
      </button>
      <button
        class="btn"
        title="重置全部设置"
        @click="resetProject()"
      >
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7">
          <path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5" />
        </svg>
        <span class="hidden lg:inline">重置</span>
      </button>
      <span class="mx-0.5 h-5 w-px bg-white/10" />
      <button class="btn btn-icon" title="设置面板" @click="emit('open-panel')">
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7">
          <path d="M4 6h16M4 12h16M4 18h16" />
          <circle cx="9" cy="6" r="2" fill="currentColor" stroke="none" />
          <circle cx="15" cy="12" r="2" fill="currentColor" stroke="none" />
          <circle cx="8" cy="18" r="2" fill="currentColor" stroke="none" />
        </svg>
      </button>
      <button class="btn btn-primary" title="导出图片" @click="emit('open-export')">
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8">
          <path d="M12 4v11m0 0 4-4m-4 4-4-4" />
          <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
        </svg>
        导出
      </button>
    </div>
  </header>
</template>
