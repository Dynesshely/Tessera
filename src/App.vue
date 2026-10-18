<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import BoardCanvas from './components/BoardCanvas.vue';
import TopBar from './components/TopBar.vue';
import SettingsPanel from './components/SettingsPanel.vue';
import WinOverlay from './components/WinOverlay.vue';
import { init, newGameFromFile, reshuffle, ui } from './core/store';

const board = ref<InstanceType<typeof BoardCanvas> | null>(null);
const panelOpen = ref(false);
const panelTab = ref<'image' | 'grid' | 'options'>('image');
const dropActive = ref(false);
const hintVisible = ref(true);
let dragDepth = 0;

function openSettings(tab: 'image' | 'grid' | 'options' = 'image'): void {
  panelTab.value = tab;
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
  const file = e.dataTransfer?.files?.[0];
  if (file && file.type.startsWith('image/')) void newGameFromFile(file);
}

const zoomText = computed(() => `${Math.round(100)}%`);

onMounted(async () => {
  await init();
  window.setTimeout(() => {
    hintVisible.value = false;
  }, 10000);
  window.addEventListener('keydown', (e) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if (e.key === 'r' || e.key === 'R') reshuffle();
    if (e.key === 'Escape') panelOpen.value = false;
  });
});
</script>

<template>
  <div
    class="relative h-full w-full overflow-hidden bg-abyss-900"
    @dragenter.prevent="onDragEnter"
    @dragover.prevent
    @dragleave.prevent="onDragLeave"
    @drop.prevent="onDrop"
  >
    <BoardCanvas ref="board" />
    <TopBar @open-settings="openSettings" />

    <!-- 底部：缩放 + 提示 + 进度 -->
    <div class="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-wrap items-end justify-between gap-2 p-3">
      <div class="panel pointer-events-auto flex items-center gap-1 p-1.5">
        <button class="btn btn-icon" title="缩小" @click="board?.zoomBy(0.8)">
          <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 12h14" /></svg>
        </button>
        <span class="min-w-[3.2rem] text-center text-[12px] tabular-nums text-slate-300">{{ zoomText }}</span>
        <button class="btn btn-icon" title="放大" @click="board?.zoomBy(1.25)">
          <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 5v14M5 12h14" /></svg>
        </button>
        <button class="btn" title="适应窗口" @click="board?.fit()">
          <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7">
            <path d="M4 9V4h5M20 15v5h-5M15 4h5v5M9 20H4v-5" />
          </svg>
          <span class="hidden sm:inline">适应</span>
        </button>
      </div>

      <Transition
        enter-active-class="transition duration-300"
        enter-from-class="translate-y-2 opacity-0"
        enter-to-class="translate-y-0 opacity-100"
        leave-active-class="transition duration-500"
        leave-from-class="opacity-100"
        leave-to-class="opacity-0"
      >
        <p v-if="hintVisible" class="panel pointer-events-none px-3 py-2 text-[11px] text-slate-400">
          拖动拼块，靠近正确位置会自动吸附咬合 · 空白处拖动平移 · 滚轮缩放 · 按住空格看全图
        </p>
      </Transition>
    </div>

    <!-- 完成度进度条 -->
    <div class="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[3px] bg-white/5">
      <div
        class="h-full bg-gradient-to-r from-amber-300 via-amber-400 to-sky-400 transition-[width] duration-300"
        :style="{ width: `${Math.round(ui.progress * 100)}%` }"
      />
    </div>

    <!-- 提示条 -->
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0 -translate-y-2"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-200 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 -translate-y-2"
    >
      <div
        v-if="ui.toast"
        class="panel pointer-events-none absolute left-1/2 top-20 z-30 -translate-x-1/2 px-4 py-2 text-[12px] text-slate-100 shadow-xl"
      >
        {{ ui.toast }}
      </div>
    </Transition>

    <!-- 载入中 -->
    <div v-if="ui.busy" class="absolute inset-0 z-40 grid place-items-center bg-abyss-950/60 backdrop-blur-sm">
      <span class="panel px-5 py-3 text-[13px] text-slate-200">正在切图…</span>
    </div>

    <!-- 拖放提示 -->
    <div
      v-if="dropActive"
      class="absolute inset-0 z-40 grid place-items-center bg-abyss-950/70 backdrop-blur-sm"
    >
      <div class="rounded-3xl border-2 border-dashed border-amber-300/60 px-10 py-8 text-center">
        <p class="text-[15px] font-medium text-amber-200">松手载入这张图片</p>
        <p class="mt-1 text-[11px] text-slate-400">图片只在本地处理，不会上传</p>
      </div>
    </div>

    <SettingsPanel
      :open="panelOpen"
      :tab="panelTab"
      @close="panelOpen = false"
      @update:tab="panelTab = $event"
    />
    <WinOverlay @open-image="openSettings('image')" />
  </div>
</template>
