<script setup lang="ts">
import { computed, ref } from 'vue';
import { prettySize } from '../core/images';
import { SAMPLES, sampleThumbnail } from '../core/samples';
import {
  addFiles,
  addSample,
  clearAllImages,
  images,
  loadAllSamples,
  project,
  removeImage,
  selectedSource,
} from '../core/store';

const fileInput = ref<HTMLInputElement | null>(null);

const usage = computed(() => {
  const map = new Map<string, number>();
  for (const c of project.cells) {
    if (c.imageId) map.set(c.imageId, (map.get(c.imageId) ?? 0) + 1);
  }
  return map;
});

function pick(): void {
  fileInput.value?.click();
}

function onPick(e: Event): void {
  const el = e.target as HTMLInputElement;
  if (el.files?.length) void addFiles(el.files);
  el.value = '';
}

function onDragStart(e: DragEvent, id: string): void {
  selectedSource.value = id;
  if (!e.dataTransfer) return;
  e.dataTransfer.setData('application/x-tessera-image', id);
  e.dataTransfer.effectAllowed = 'copy';
}
</script>

<template>
  <aside class="flex min-h-0 shrink-0 flex-col border-white/10 bg-abyss-850/60 backdrop-blur-xl lg:w-64 lg:border-r">
    <div class="flex items-center gap-2 border-b border-white/10 px-3 py-2.5">
      <span class="label">图片</span>
      <span class="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] tabular-nums text-slate-300">{{ images.length }}</span>
      <button class="btn btn-icon ml-auto" title="添加图片" @click="pick">
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.9">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
      <button
        v-if="images.length"
        class="btn btn-icon"
        title="清空全部图片"
        @click="clearAllImages()"
      >
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7">
          <path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13" />
        </svg>
      </button>
      <input ref="fileInput" type="file" accept="image/*" multiple class="hidden" @change="onPick" />
    </div>

    <!-- items-start / content-start / auto-rows-min：避免 grid 行被 flex-1 的剩余高度平均拉高 -->
    <div
      class="no-scrollbar flex items-start gap-2 overflow-x-auto p-2.5 lg:grid lg:max-h-none lg:flex-1 lg:auto-rows-min lg:grid-cols-2 lg:content-start lg:items-stretch lg:overflow-y-auto"
    >
      <button
        v-for="img in images"
        :key="img.id"
        class="group relative aspect-square w-20 shrink-0 overflow-hidden rounded-xl border bg-abyss-900 transition lg:w-full"
        :class="selectedSource === img.id ? 'border-amber-300/80 ring-2 ring-amber-300/30' : 'border-white/10 hover:border-white/30'"
        :title="`${img.name} · ${img.width}×${img.height} · ${prettySize(img.blob.size)}`"
        draggable="true"
        @click="selectedSource = selectedSource === img.id ? null : img.id"
        @dragstart="onDragStart($event, img.id)"
      >
        <img :src="img.thumb" :alt="img.name" class="h-full w-full object-cover" draggable="false" />
        <span
          v-if="usage.get(img.id)"
          class="absolute left-1 top-1 rounded-md bg-abyss-950/80 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200"
        >
          ×{{ usage.get(img.id) }}
        </span>
        <span
          class="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-abyss-950 via-abyss-950/85 to-transparent px-1.5 pb-1 pt-5 text-left text-[10px] font-medium text-slate-100"
        >
          {{ img.name }}
        </span>
        <span
          role="button"
          title="移除这张图"
          class="absolute right-1 top-1 hidden h-5 w-5 place-items-center rounded-md bg-abyss-950/80 text-slate-300 hover:bg-rose-500/80 hover:text-white group-hover:grid"
          @click.stop="removeImage(img.id)"
        >
          <svg viewBox="0 0 24 24" class="h-3 w-3" fill="none" stroke="currentColor" stroke-width="2.4">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </span>
      </button>

      <button
        v-if="!images.length"
        class="flex aspect-square w-20 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-white/20 text-slate-400 transition hover:border-amber-300/50 hover:text-amber-200 lg:w-full"
        @click="pick"
      >
        <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.7">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M12 9v6M9 12h6" />
        </svg>
        <span class="text-[10px]">添加图片</span>
      </button>
    </div>

    <div class="border-t border-white/10 px-3 py-2.5">
      <div class="flex items-center gap-2">
        <span class="label">示例图</span>
        <button class="chip ml-auto" title="一键载入全部示例图" @click="loadAllSamples()">全部载入</button>
      </div>
      <div class="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1 lg:grid lg:grid-cols-3">
        <button
          v-for="s in SAMPLES"
          :key="s.id"
          class="relative h-11 w-16 shrink-0 overflow-hidden rounded-lg border border-white/10 transition hover:border-amber-300/60 lg:w-full"
          :title="`添加示例图：${s.name}`"
          @click="addSample(s.id)"
        >
          <img :src="sampleThumbnail(s.id)" :alt="s.name" class="h-full w-full object-cover" />
        </button>
      </div>
      <p class="mt-1 text-[10px] leading-relaxed text-slate-500">
        点选图片后点格子即可放入 / 互换；也可直接把图片拖进格子。
      </p>
    </div>
  </aside>
</template>
