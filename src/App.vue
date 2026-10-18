<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import CellToolbar from './components/CellToolbar.vue';
import ExportPanel from './components/ExportPanel.vue';
import LayoutPanel from './components/LayoutPanel.vue';
import SourceStrip from './components/SourceStrip.vue';
import StageCanvas from './components/StageCanvas.vue';
import StylePanel from './components/StylePanel.vue';
import TopBar from './components/TopBar.vue';
import {
  addFiles,
  busy,
  clearCell,
  init,
  panCell,
  selectCell,
  selectedCell,
  toast,
} from './core/store';

type Tab = 'layout' | 'style' | 'export';

const tab = ref<Tab>('layout');
const panelOpen = ref(false);
const dropActive = ref(false);
let dragDepth = 0;

function openPanel(next: Tab): void {
  tab.value = next;
  panelOpen.value = true;
}

function onDragEnter(e: DragEvent): void {
  if (!e.dataTransfer?.types.includes('Files')) return;
  dragDepth++;
  dropActive.value = true;
}

function onDragLeave(): void {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) dropActive.value = false;
}

function onDrop(e: DragEvent): void {
  dragDepth = 0;
  dropActive.value = false;
  const files = e.dataTransfer?.files;
  if (files?.length) void addFiles(files);
}

function onKeyDown(e: KeyboardEvent): void {
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  const idx = selectedCell.value;
  if (e.key === 'Escape') {
    selectCell(null);
    panelOpen.value = false;
    return;
  }
  if (idx === null) return;
  const step = e.shiftKey ? 2 : 12;
  if (e.key === 'ArrowLeft') {
    e.preventDefault();
    panCell(idx, -step, 0);
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    panCell(idx, step, 0);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    panCell(idx, 0, -step);
  } else if (e.key === 'ArrowDown') {
    e.preventDefault();
    panCell(idx, 0, step);
  } else if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    clearCell(idx);
  }
}

onMounted(async () => {
  await init();
  window.addEventListener('keydown', onKeyDown);
});

onBeforeUnmount(() => window.removeEventListener('keydown', onKeyDown));
</script>

<template>
  <div
    class="flex h-full w-full flex-col overflow-hidden bg-abyss-900"
    @dragenter.prevent="onDragEnter"
    @dragover.prevent
    @dragleave.prevent="onDragLeave"
    @drop.prevent="onDrop"
  >
    <TopBar @open-panel="openPanel('layout')" @open-export="openPanel('export')" />

    <div class="flex min-h-0 flex-1 flex-col lg:flex-row">
      <SourceStrip />

      <main class="relative flex min-h-0 flex-1 flex-col bg-abyss-950">
        <StageCanvas />
        <CellToolbar />
      </main>

      <aside
        class="fixed inset-x-0 bottom-0 z-30 max-h-[72vh] overflow-y-auto border-t border-white/10 bg-abyss-850/95 px-4 pb-5 pt-3 backdrop-blur-xl transition-transform duration-200 lg:static lg:z-auto lg:max-h-none lg:w-[21rem] lg:shrink-0 lg:translate-y-0 lg:border-l lg:border-t-0 lg:bg-abyss-850/60 lg:py-4"
        :class="panelOpen ? 'translate-y-0' : 'translate-y-full lg:translate-y-0'"
      >
        <div class="mb-3 flex items-center gap-1">
          <button
            v-for="t in ([['layout', '布局'], ['style', '样式'], ['export', '导出']] as const)"
            :key="t[0]"
            class="chip"
            :class="{ 'chip-on': tab === t[0] }"
            @click="tab = t[0]"
          >
            {{ t[1] }}
          </button>
          <button class="btn btn-icon ml-auto lg:hidden" title="收起" @click="panelOpen = false">
            <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.9">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div class="pb-24 lg:pb-0">
          <LayoutPanel v-if="tab === 'layout'" />
          <StylePanel v-else-if="tab === 'style'" />
          <ExportPanel v-else />
        </div>
      </aside>
    </div>

    <!-- 提示 -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 -translate-y-2"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-200 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 -translate-y-2"
    >
      <div
        v-if="toast"
        class="panel pointer-events-none absolute left-1/2 top-16 z-40 -translate-x-1/2 px-4 py-2 text-[12px] text-slate-100 shadow-xl"
      >
        {{ toast }}
      </div>
    </Transition>

    <!-- 载入中 -->
    <div v-if="busy.loading" class="absolute inset-0 z-50 grid place-items-center bg-abyss-950/60 backdrop-blur-sm">
      <span class="panel px-5 py-3 text-[13px] text-slate-200">正在处理图片…</span>
    </div>

    <!-- 拖放导入 -->
    <div v-if="dropActive" class="absolute inset-0 z-50 grid place-items-center bg-abyss-950/70 backdrop-blur-sm">
      <div class="rounded-3xl border-2 border-dashed border-amber-300/60 px-10 py-8 text-center">
        <p class="text-[15px] font-medium text-amber-200">松手添加这些图片</p>
        <p class="mt-1 text-[11px] text-slate-400">支持一次拖入多张；图片只在本地处理，不会上传</p>
      </div>
    </div>
  </div>
</template>
