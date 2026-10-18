<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { RATIO_PRESETS, TEMPLATES, computeRects, emptyInsets, type LayoutTemplate } from '../core/layout';
import { canvasSize, project, setCustomGrid, setRatio, setTemplate, template } from '../core/store';

const ratio = computed(() => project.ratio);
const isCustom = computed(() => project.templateId.startsWith('custom-'));

const draftCols = ref(project.customCols);
const draftRows = ref(project.customRows);
watch(
  () => [project.customCols, project.customRows],
  ([c, r]) => {
    draftCols.value = c!;
    draftRows.value = r!;
  },
);

const customRatio = ref({ w: project.ratio.w, h: project.ratio.h });
watch(
  () => project.ratio,
  (r) => {
    customRatio.value = { w: r.w, h: r.h };
  },
);

/** 模板缩略图：直接复用真实布局算法，按当前画布比例渲染 */
function mini(tpl: LayoutTemplate): { left: string; top: string; width: string; height: string }[] {
  const W = 100;
  const H = (100 * ratio.value.h) / ratio.value.w;
  return computeRects(tpl, W, H, emptyInsets(), 3).map((r) => ({
    left: `${(r.x / W) * 100}%`,
    top: `${(r.y / H) * 100}%`,
    width: `${(r.w / W) * 100}%`,
    height: `${(r.h / H) * 100}%`,
  }));
}

const ratioGroups = computed(() => {
  const map = new Map<string, typeof RATIO_PRESETS>();
  for (const p of RATIO_PRESETS) {
    const list = map.get(p.group) ?? [];
    list.push(p);
    map.set(p.group, list);
  }
  return [...map.entries()];
});

function ratioActive(w: number, h: number): boolean {
  return Math.abs(project.ratio.w / project.ratio.h - w / h) < 1e-6;
}

function step(which: 'cols' | 'rows', delta: number): void {
  const cols = which === 'cols' ? draftCols.value + delta : draftCols.value;
  const rows = which === 'rows' ? draftRows.value + delta : draftRows.value;
  draftCols.value = Math.max(1, Math.min(8, cols));
  draftRows.value = Math.max(1, Math.min(8, rows));
  setCustomGrid(draftCols.value, draftRows.value);
}
</script>

<template>
  <div class="space-y-6">
    <section class="space-y-2">
      <div class="flex items-baseline justify-between">
        <p class="label">预置布局</p>
        <span class="text-[11px] text-slate-400">{{ template.cells.length }} 格</span>
      </div>
      <div class="grid grid-cols-4 gap-2">
        <button
          v-for="tpl in TEMPLATES"
          :key="tpl.id"
          class="group rounded-xl border p-1.5 transition"
          :class="project.templateId === tpl.id ? 'border-amber-300/70 bg-amber-300/10' : 'border-white/10 hover:border-white/30'"
          :title="tpl.name"
          @click="setTemplate(tpl.id)"
        >
          <span
            class="relative block w-full overflow-hidden rounded-md bg-abyss-900"
            :style="{ aspectRatio: `${ratio.w} / ${ratio.h}` }"
          >
            <span
              v-for="(r, i) in mini(tpl)"
              :key="i"
              class="absolute rounded-[2px] bg-gradient-to-br from-slate-500/70 to-slate-600/50 group-hover:from-amber-300/70 group-hover:to-amber-500/50"
              :style="r"
            />
          </span>
          <span class="mt-1 block truncate text-center text-[10px] text-slate-400">{{ tpl.name }}</span>
        </button>
      </div>
    </section>

    <section class="space-y-2">
      <p class="label">自定义网格</p>
      <div class="grid grid-cols-2 gap-2">
        <div class="rounded-xl border border-white/10 bg-white/5 p-2">
          <p class="text-[11px] text-slate-400">列数</p>
          <div class="mt-1 flex items-center gap-1">
            <button class="btn btn-icon h-7 w-7" @click="step('cols', -1)">−</button>
            <span class="flex-1 text-center text-[13px] tabular-nums text-slate-100">{{ draftCols }}</span>
            <button class="btn btn-icon h-7 w-7" @click="step('cols', 1)">+</button>
          </div>
        </div>
        <div class="rounded-xl border border-white/10 bg-white/5 p-2">
          <p class="text-[11px] text-slate-400">行数</p>
          <div class="mt-1 flex items-center gap-1">
            <button class="btn btn-icon h-7 w-7" @click="step('rows', -1)">−</button>
            <span class="flex-1 text-center text-[13px] tabular-nums text-slate-100">{{ draftRows }}</span>
            <button class="btn btn-icon h-7 w-7" @click="step('rows', 1)">+</button>
          </div>
        </div>
      </div>
      <p class="text-[11px] text-slate-500">
        等分网格，1–8 行 / 列；已有图片会自动重新铺满。
        <span v-if="isCustom" class="text-amber-200">当前使用自定义网格。</span>
      </p>
    </section>

    <section class="space-y-2">
      <div class="flex items-baseline justify-between">
        <p class="label">画布比例</p>
        <span class="text-[11px] tabular-nums text-slate-400">{{ canvasSize.w }} × {{ canvasSize.h }}</span>
      </div>
      <div v-for="[group, list] in ratioGroups" :key="group" class="space-y-1.5">
        <p class="text-[10px] tracking-wider text-slate-500">{{ group }}</p>
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="p in list"
            :key="p.label + p.group"
            class="chip"
            :class="{ 'chip-on': ratioActive(p.w, p.h) }"
            @click="setRatio(p.w, p.h)"
          >
            {{ p.label }}
          </button>
        </div>
      </div>
      <div class="flex items-center gap-2 pt-1">
        <input
          v-model.number="customRatio.w"
          type="number"
          min="1"
          class="field h-8 w-full px-2 py-1 text-center text-[12px]"
          @change="setRatio(customRatio.w, customRatio.h)"
        />
        <span class="text-slate-500">:</span>
        <input
          v-model.number="customRatio.h"
          type="number"
          min="1"
          class="field h-8 w-full px-2 py-1 text-center text-[12px]"
          @change="setRatio(customRatio.w, customRatio.h)"
        />
      </div>
    </section>
  </div>
</template>
