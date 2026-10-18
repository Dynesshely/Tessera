<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue';
import { SAMPLES, sampleThumbnail } from '../core/samples';
import {
  applySettings,
  clearSession,
  newGameFromSample,
  newGameFromFile,
  rebuildCurrent,
  settings,
  showToast,
  ui,
} from '../core/store';

const props = defineProps<{ open: boolean; tab: 'image' | 'grid' | 'options' }>();
const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'update:tab', tab: 'image' | 'grid' | 'options'): void;
}>();

const draft = reactive({
  rows: settings.rows,
  cols: settings.cols,
  jitter: settings.jitter,
  tabSize: settings.tabSize,
  snap: settings.snap,
});

const fileInput = ref<HTMLInputElement | null>(null);

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    draft.rows = settings.rows;
    draft.cols = settings.cols;
    draft.jitter = settings.jitter;
    draft.tabSize = settings.tabSize;
    draft.snap = settings.snap;
  },
);

const dirty = computed(
  () =>
    draft.rows !== settings.rows ||
    draft.cols !== settings.cols ||
    Math.abs(draft.jitter - settings.jitter) > 1e-4 ||
    Math.abs(draft.tabSize - settings.tabSize) > 1e-4 ||
    Math.abs(draft.snap - settings.snap) > 1e-4,
);

const pieceCount = computed(() => Math.max(1, draft.rows * draft.cols));

const PRESETS: { name: string; rows: number; cols: number }[] = [
  { name: '轻松', rows: 2, cols: 3 },
  { name: '普通', rows: 3, cols: 4 },
  { name: '挑战', rows: 4, cols: 6 },
  { name: '硬核', rows: 6, cols: 8 },
  { name: '地狱', rows: 9, cols: 12 },
];

function applyPreset(p: { rows: number; cols: number }): void {
  draft.rows = p.rows;
  draft.cols = p.cols;
  apply();
}

function apply(): void {
  applySettings({ ...draft });
  rebuildCurrent();
  emit('close');
}

function chooseSample(id: string): void {
  newGameFromSample(id);
  emit('close');
}

function onPick(e: Event): void {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (file) void newGameFromFile(file);
  emit('close');
}

function switchClass(on: boolean): string {
  return on ? 'bg-amber-400' : 'bg-white/15';
}

function knobClass(on: boolean): string {
  return on ? 'left-[1.125rem]' : 'left-0.5';
}
</script>

<template>
  <div class="pointer-events-none fixed inset-0 z-30">
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition duration-150"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="props.open"
        class="pointer-events-auto absolute inset-0 bg-abyss-950/40 backdrop-blur-[2px] lg:hidden"
        @click="emit('close')"
      />
    </Transition>

    <Transition
      enter-active-class="transition duration-250 ease-out"
      enter-from-class="translate-x-8 opacity-0"
      enter-to-class="translate-x-0 opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="translate-x-0 opacity-100"
      leave-to-class="translate-x-8 opacity-0"
    >
      <aside
        v-if="props.open"
        class="panel pointer-events-auto absolute inset-y-3 right-3 flex w-[23rem] max-w-[calc(100vw-1.5rem)] flex-col overflow-hidden"
      >
        <div class="flex items-center gap-2 border-b border-white/10 px-4 py-3">
          <nav class="flex gap-1">
            <button
              v-for="t in (['image', 'grid', 'options'] as const)"
              :key="t"
              class="chip"
              :class="{ 'chip-on': props.tab === t }"
              @click="emit('update:tab', t)"
            >
              {{ t === 'image' ? '图片' : t === 'grid' ? '网格布局' : '设置' }}
            </button>
          </nav>
          <button class="btn btn-icon ml-auto" title="关闭" @click="emit('close')">
            <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.8">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>

        <div class="no-scrollbar flex-1 space-y-5 overflow-y-auto px-4 py-4">
          <!-- 图片 -->
          <section v-if="props.tab === 'image'" class="space-y-3">
            <p class="label">内置示例（离线生成）</p>
            <div class="grid grid-cols-2 gap-2">
              <button
                v-for="s in SAMPLES"
                :key="s.id"
                class="group overflow-hidden rounded-xl border text-left transition"
                :class="ui.sampleId === s.id && ui.kind === 'sample' ? 'border-amber-300/60' : 'border-white/10 hover:border-white/30'"
                @click="chooseSample(s.id)"
              >
                <img :src="sampleThumbnail(s.id)" :alt="s.name" class="h-20 w-full object-cover" />
                <span class="block px-2 py-1.5">
                  <span class="block text-[12px] font-medium text-slate-100">{{ s.name }}</span>
                  <span class="block text-[10px] text-slate-400">{{ s.tag }}</span>
                </span>
              </button>
            </div>

            <p class="label pt-1">自己的图片</p>
            <button class="btn w-full" @click="fileInput?.click()">
              <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7">
                <path d="M12 16V4m0 0L8 8m4-4 4 4" />
                <path d="M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
              </svg>
              选择本地图片
            </button>
            <input ref="fileInput" type="file" accept="image/*" class="hidden" @change="onPick" />
            <p class="text-[11px] leading-relaxed text-slate-400">
              也可以直接把图片<b class="text-slate-200">拖进窗口</b>。图片只留在本机浏览器里，
              不会上传到任何服务器。
            </p>
          </section>

          <!-- 网格布局 -->
          <section v-else-if="props.tab === 'grid'" class="space-y-4">
            <div class="space-y-2">
              <p class="label">快捷难度</p>
              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="p in PRESETS"
                  :key="p.name"
                  class="chip"
                  :class="{ 'chip-on': draft.rows === p.rows && draft.cols === p.cols }"
                  @click="applyPreset(p)"
                >
                  {{ p.name }} · {{ p.cols * p.rows }}
                </button>
              </div>
            </div>

            <div class="space-y-2">
              <div class="flex items-baseline justify-between">
                <span class="label">列数（横向）</span>
                <span class="text-[12px] text-slate-200">{{ draft.cols }}</span>
              </div>
              <input v-model.number="draft.cols" type="range" min="2" max="20" step="1" />
            </div>

            <div class="space-y-2">
              <div class="flex items-baseline justify-between">
                <span class="label">行数（纵向）</span>
                <span class="text-[12px] text-slate-200">{{ draft.rows }}</span>
              </div>
              <input v-model.number="draft.rows" type="range" min="2" max="16" step="1" />
            </div>

            <div class="space-y-2">
              <div class="flex items-baseline justify-between">
                <span class="label">网格不规则度</span>
                <span class="text-[12px] text-slate-200">{{ Math.round(draft.jitter * 100) }}%</span>
              </div>
              <input v-model.number="draft.jitter" type="range" min="0" max="0.4" step="0.01" />
              <p class="text-[11px] text-slate-400">0 = 等分网格；越大每一行/列的分隔线越自由，得到真正"自定义"的块形。</p>
            </div>

            <div class="space-y-2">
              <div class="flex items-baseline justify-between">
                <span class="label">凸起大小</span>
                <span class="text-[12px] text-slate-200">{{ Math.round(draft.tabSize * 100) }}%</span>
              </div>
              <input v-model.number="draft.tabSize" type="range" min="0.12" max="0.4" step="0.01" />
            </div>

            <div class="space-y-2">
              <div class="flex items-baseline justify-between">
                <span class="label">吸附强度</span>
                <span class="text-[12px] text-slate-200">{{ draft.snap.toFixed(2) }}×</span>
              </div>
              <input v-model.number="draft.snap" type="range" min="0.2" max="1.8" step="0.05" />
            </div>

            <p class="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] text-slate-300">
              当前配置：<b class="text-amber-200">{{ draft.cols }} × {{ draft.rows }}</b> = {{ pieceCount }} 块
              <span v-if="dirty" class="block pt-1 text-amber-200/90">参数已改动，应用后会重新开局（进度清零）</span>
            </p>

            <div class="flex gap-2">
              <button class="btn btn-primary flex-1" :disabled="!dirty" @click="apply">应用并重新开局</button>
              <button class="btn" :disabled="!dirty" @click="rebuildCurrent()">只换布局</button>
            </div>
          </section>

          <!-- 设置 -->
          <section v-else class="space-y-3">
            <button
              class="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left text-[13px] text-slate-200 transition hover:border-white/20"
              @click="settings.boardSnap = !settings.boardSnap"
            >
              <span>
                底板吸附
                <span class="block text-[11px] text-slate-400">拖到正确位置时自动归位</span>
              </span>
              <span class="relative h-5 w-9 shrink-0 rounded-full transition" :class="switchClass(settings.boardSnap)">
                <span class="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all" :class="knobClass(settings.boardSnap)" />
              </span>
            </button>

            <button
              class="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left text-[13px] text-slate-200 transition hover:border-white/20"
              @click="settings.showGhost = !settings.showGhost"
            >
              <span>底板虚影</span>
              <span class="relative h-5 w-9 shrink-0 rounded-full transition" :class="switchClass(settings.showGhost)">
                <span class="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all" :class="knobClass(settings.showGhost)" />
              </span>
            </button>

            <button
              class="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left text-[13px] text-slate-200 transition hover:border-white/20"
              @click="settings.showGrid = !settings.showGrid"
            >
              <span>分块参考线</span>
              <span class="relative h-5 w-9 shrink-0 rounded-full transition" :class="switchClass(settings.showGrid)">
                <span class="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all" :class="knobClass(settings.showGrid)" />
              </span>
            </button>

            <button
              class="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left text-[13px] text-slate-200 transition hover:border-white/20"
              @click="settings.sound = !settings.sound"
            >
              <span>音效</span>
              <span class="relative h-5 w-9 shrink-0 rounded-full transition" :class="switchClass(settings.sound)">
                <span class="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all" :class="knobClass(settings.sound)" />
              </span>
            </button>

            <div class="space-y-2 pt-2">
              <p class="label">快捷键</p>
              <ul class="space-y-1 text-[11px] leading-relaxed text-slate-400">
                <li><b class="text-slate-200">拖动</b> 拼块 / 整组 · <b class="text-slate-200">空白处拖动</b> 平移画布</li>
                <li><b class="text-slate-200">滚轮 / 双指</b> 缩放 · <b class="text-slate-200">双击</b> 复位视图</li>
                <li><b class="text-slate-200">空格</b> 按住偷看完整图 · <b class="text-slate-200">F</b> 适应窗口 · <b class="text-slate-200">R</b> 打散</li>
              </ul>
            </div>

            <div class="space-y-2 pt-2">
              <p class="label">数据</p>
              <button
                class="btn w-full"
                @click="clearSession(); showToast('存档已清空，刷新即回到示例图')"
              >
                清空本地存档（图片 + 进度）
              </button>
              <p class="text-[11px] text-slate-400">
                进度保存在浏览器 IndexedDB，断网也能继续；卸载 PWA 或清空站点数据会一并删除。
              </p>
            </div>

            <div class="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[11px] leading-relaxed text-slate-400">
              <b class="text-slate-200">Tessera</b> · 浏览器拼图工坊<br />
              经典凹凸拼块 · 自定义网格布局 · 离线可用<br />
              全部计算在本地完成，无任何网络请求。
            </div>
          </section>
        </div>
      </aside>
    </Transition>
  </div>
</template>
