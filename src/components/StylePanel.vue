<script setup lang="ts">
import { computed, ref } from 'vue';
import { images, project } from '../core/store';

const linked = ref(true);

const insets = computed(() => project.insets);
const backgrounds = ['#0b1020', '#f8fafc', '#111827', '#f5e6d3', '#1f2937', 'transparent'];

function setInset(side: 'top' | 'right' | 'bottom' | 'left', value: number): void {
  const v = Math.max(0, Math.min(400, Math.round(Number(value) || 0)));
  if (linked.value) {
    project.insets = { top: v, right: v, bottom: v, left: v };
  } else {
    project.insets[side] = v;
  }
}

function setAll(v: number): void {
  const n = Math.max(0, Math.min(400, Math.round(v)));
  project.insets = { top: n, right: n, bottom: n, left: n };
}

const densityOptions = [
  { id: 'sparse', label: '稀疏' },
  { id: 'medium', label: '中等' },
  { id: 'dense', label: '密集' },
] as const;</script>

<template>
  <div class="space-y-6">
    <section class="space-y-3">
      <p class="label">间距与圆角</p>
      <div class="space-y-1.5">
        <div class="flex items-baseline justify-between">
          <span class="text-[12px] text-slate-300">格子间距</span>
          <span class="text-[11px] tabular-nums text-slate-400">{{ project.gap }} px</span>
        </div>
        <input v-model.number="project.gap" type="range" min="0" max="120" step="1" />
      </div>
      <div class="space-y-1.5">
        <div class="flex items-baseline justify-between">
          <span class="text-[12px] text-slate-300">圆角</span>
          <span class="text-[11px] tabular-nums text-slate-400">{{ project.radius }} px</span>
        </div>
        <input v-model.number="project.radius" type="range" min="0" max="120" step="1" />
      </div>
    </section>

    <section class="space-y-2">
      <div class="flex items-center justify-between">
        <p class="label">画布边距</p>
        <button class="chip" :class="{ 'chip-on': linked }" @click="linked = !linked">
          {{ linked ? '四边联动' : '分别设置' }}
        </button>
      </div>
      <div v-if="linked" class="space-y-1.5">
        <div class="flex items-baseline justify-between">
          <span class="text-[12px] text-slate-300">四周留白</span>
          <span class="text-[11px] tabular-nums text-slate-400">{{ insets.top }} px</span>
        </div>
        <input :value="insets.top" type="range" min="0" max="200" step="1" @input="setAll(Number(($event.target as HTMLInputElement).value))" />
      </div>
      <div v-else class="grid grid-cols-4 gap-1.5">
        <label v-for="side in (['top', 'right', 'bottom', 'left'] as const)" :key="side" class="space-y-1">
          <span class="block text-center text-[10px] text-slate-400">
            {{ side === 'top' ? '上' : side === 'right' ? '右' : side === 'bottom' ? '下' : '左' }}
          </span>
          <input
            :value="insets[side]"
            type="number"
            min="0"
            max="400"
            class="field px-1 py-1 text-center text-[12px]"
            @change="setInset(side, Number(($event.target as HTMLInputElement).value))"
          />
        </label>
      </div>
    </section>

    <section class="space-y-2">
      <p class="label">背景</p>
      <div class="flex items-center gap-2">
        <input
          :value="project.background === 'transparent' ? '#0b1020' : project.background"
          type="color"
          class="h-8 w-12 shrink-0 rounded-lg border border-white/10 bg-transparent"
          @input="project.background = ($event.target as HTMLInputElement).value"
        />
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="c in backgrounds"
            :key="c"
            class="h-7 w-7 rounded-lg border transition"
            :class="project.background === c ? 'border-amber-300' : 'border-white/15 hover:border-white/40'"
            :style="{
              background:
                c === 'transparent'
                  ? 'repeating-conic-gradient(#334155 0% 25%, #1e293b 0% 50%) 50% / 10px 10px'
                  : c,
            }"
            :title="c === 'transparent' ? '透明（仅 PNG 支持）' : c"
            @click="project.background = c"
          />
        </div>
      </div>
      <label class="block space-y-1">
        <span class="text-[11px] text-slate-400">背景图（铺满整张画布，空格与间隙会露出它）</span>
        <select v-model="project.backgroundImageId" class="field py-1.5 text-[12px]">
          <option :value="null">不使用</option>
          <option v-for="img in images" :key="img.id" :value="img.id">{{ img.name }}</option>
        </select>
      </label>
    </section>

    <section class="space-y-3">
      <div class="flex items-center justify-between">
        <p class="label">水印</p>
        <button
          class="relative h-5 w-9 shrink-0 rounded-full transition"
          :class="project.watermark.enabled ? 'bg-amber-400' : 'bg-white/15'"
          @click="project.watermark.enabled = !project.watermark.enabled"
        >
          <span
            class="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all"
            :class="project.watermark.enabled ? 'left-[1.125rem]' : 'left-0.5'"
          />
        </button>
      </div>
      <template v-if="project.watermark.enabled">
        <div class="flex items-center gap-2">
          <input v-model="project.watermark.text" type="text" maxlength="24" class="field py-1.5 text-[12px]" placeholder="水印文字" />
          <input v-model="project.watermark.color" type="color" class="h-8 w-10 shrink-0 rounded-lg border border-white/10 bg-transparent" />
        </div>
        <div class="space-y-1.5">
          <div class="flex items-baseline justify-between">
            <span class="text-[12px] text-slate-300">字号</span>
            <span class="text-[11px] tabular-nums text-slate-400">{{ project.watermark.size }} px</span>
          </div>
          <input v-model.number="project.watermark.size" type="range" min="10" max="80" step="1" />
        </div>
        <div class="space-y-1.5">
          <div class="flex items-baseline justify-between">
            <span class="text-[12px] text-slate-300">透明度</span>
            <span class="text-[11px] tabular-nums text-slate-400">{{ project.watermark.opacity.toFixed(2) }}</span>
          </div>
          <input v-model.number="project.watermark.opacity" type="range" min="0.02" max="1" step="0.01" />
        </div>
        <div class="space-y-1.5">
          <div class="flex items-baseline justify-between">
            <span class="text-[12px] text-slate-300">旋转角度</span>
            <span class="text-[11px] tabular-nums text-slate-400">{{ project.watermark.angle }}°</span>
          </div>
          <input v-model.number="project.watermark.angle" type="range" min="-90" max="90" step="1" />
        </div>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="d in densityOptions"
            :key="d.id"
            class="chip"
            :class="{ 'chip-on': project.watermark.density === d.id }"
            @click="project.watermark.density = d.id"
          >
            {{ d.label }}
          </button>
        </div>
      </template>
    </section>
  </div>
</template>
