<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  MAX_WIDTH,
  MIN_WIDTH,
  autoResolution,
  canvasSize,
  copyToClipboard,
  exportImage,
  filledCount,
  project,
  busy,
  setOutputMode,
  template,
} from '../core/store';

type Quality = 'png' | 'jpeg-hd' | 'jpeg-std';

const quality = ref<Quality>('jpeg-hd');
const widthPresets = [1080, 1600, 2048, 2560, 3000, 4000];

const totalPixels = computed(() => canvasSize.value.w * canvasSize.value.h);
const megaPixels = computed(() => (totalPixels.value / 1_000_000).toFixed(1));

const qualityOptions: { id: Quality; label: string; hint: string }[] = [
  { id: 'jpeg-hd', label: '高清 JPG', hint: '质量 95%，适合分享' },
  { id: 'jpeg-std', label: '标准 JPG', hint: '质量 82%，体积更小' },
  { id: 'png', label: '无损 PNG', hint: '支持透明背景' },
];

async function run(): Promise<void> {
  if (quality.value === 'png') await exportImage('png', 1);
  else if (quality.value === 'jpeg-hd') await exportImage('jpeg', 0.95);
  else await exportImage('jpeg', 0.82);
}

const transparentWarn = computed(() => project.background === 'transparent' && quality.value !== 'png');
const isAuto = computed(() => project.outputMode === 'auto');
const autoRes = computed(() => autoResolution.value);
</script>

<template>
  <div class="space-y-6">
    <section class="space-y-3">
      <div class="flex items-baseline justify-between">
        <p class="label">导出分辨率</p>
        <span class="text-[11px] tabular-nums" :class="isAuto ? 'text-amber-200' : 'text-slate-400'">
          {{ canvasSize.w }} × {{ canvasSize.h }} · {{ megaPixels }} MP
        </span>
      </div>

      <div class="grid grid-cols-2 gap-1.5">
        <button
          class="rounded-xl border px-2 py-2 text-[12px] transition"
          :class="isAuto ? 'border-amber-300/60 bg-amber-300/10 text-amber-100' : 'border-white/10 text-slate-300 hover:border-white/30'"
          title="按最高分辨率的图片决定整张图的分辨率"
          @click="setOutputMode('auto')"
        >
          原图
        </button>
        <button
          class="rounded-xl border px-2 py-2 text-[12px] transition"
          :class="!isAuto ? 'border-amber-300/60 bg-amber-300/10 text-amber-100' : 'border-white/10 text-slate-300 hover:border-white/30'"
          title="手动指定输出宽度"
          @click="setOutputMode('fixed')"
        >
          指定宽度
        </button>
      </div>

      <template v-if="isAuto">
        <div class="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] leading-relaxed text-slate-400">
          <template v-if="autoRes.base">
            以分辨率最高的 <b class="text-slate-100">{{ autoRes.base.name }}</b>
            （{{ autoRes.base.width }}×{{ autoRes.base.height }}）为基准，让它在自己的格子里正好 1:1 清晰；
            其余图片按各自比例拉伸，覆盖到自己格子上。
          </template>
          <template v-else>放入图片后会自动按最高分辨率计算。</template>
          <span v-if="autoRes.clamped" class="mt-1 block text-amber-300">
            理想尺寸约 {{ autoRes.ideal }} px，受上限限制按 {{ autoRes.width }} px 输出。
          </span>
        </div>
      </template>

      <template v-else>
        <input
          :value="project.outputWidth"
          type="range"
          :min="MIN_WIDTH"
          :max="MAX_WIDTH"
          step="10"
          @input="project.outputWidth = Number(($event.target as HTMLInputElement).value)"
        />
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="w in widthPresets"
            :key="w"
            class="chip"
            :class="{ 'chip-on': project.outputWidth === w }"
            @click="project.outputWidth = w"
          >
            {{ w }}px
          </button>
        </div>
        <p class="text-[11px] text-slate-500">
          宽度决定清晰度；高度按画布比例自动计算。打印 A4 建议 ≥ 2480px。
        </p>
      </template>
    </section>

    <section class="space-y-2">
      <p class="label">画质</p>
      <div class="grid grid-cols-3 gap-1.5">
        <button
          v-for="q in qualityOptions"
          :key="q.id"
          class="rounded-xl border px-2 py-2 text-[12px] transition"
          :class="quality === q.id ? 'border-amber-300/60 bg-amber-300/10 text-amber-100' : 'border-white/10 text-slate-300 hover:border-white/30'"
          :title="q.hint"
          @click="quality = q.id"
        >
          {{ q.label }}
        </button>
      </div>
      <p class="text-[11px] text-slate-500">
        {{ qualityOptions.find((q) => q.id === quality)?.hint }}
      </p>
      <p v-if="transparentWarn" class="text-[11px] text-amber-300">
        JPG 不支持透明：导出时会自动填白底。需要透明请选无损 PNG。
      </p>
    </section>

    <section class="space-y-2">
      <p class="label">文件名</p>
      <div class="flex items-center gap-2">
        <input v-model="project.filenamePrefix" type="text" maxlength="40" class="field py-1.5 text-[12px]" placeholder="tessera" />
        <span class="shrink-0 text-[11px] text-slate-500">.{{ quality === 'png' ? 'png' : 'jpg' }}</span>
      </div>
    </section>

    <section class="space-y-2">
      <div class="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] leading-relaxed text-slate-400">
        当前作品：{{ template.cells.length }} 格 · 已放图 {{ filledCount }} 格
        <span v-if="filledCount < template.cells.length" class="text-amber-200/90">
          （空格会保留背景色/背景图）
        </span>
      </div>
      <button class="btn btn-primary w-full py-2.5" :disabled="busy.exporting || !filledCount" @click="run">
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8">
          <path d="M12 4v11m0 0 4-4m-4 4-4-4" />
          <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
        </svg>
        {{ busy.exporting ? '正在导出…' : '下载图片' }}
      </button>
      <button class="btn w-full" :disabled="!filledCount" @click="copyToClipboard()">
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7">
          <rect x="9" y="9" width="11" height="11" rx="2" />
          <path d="M15 5.5A2.5 2.5 0 0 0 12.5 3H6a2 2 0 0 0-2 2v8" />
        </svg>
        复制到剪贴板
      </button>
      <p class="text-[10px] leading-relaxed text-slate-500">
        剪贴板写入需要 HTTPS 或 localhost；纯 HTTP 的局域网地址请用「下载图片」。
      </p>
    </section>
  </div>
</template>
