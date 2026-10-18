<script setup lang="ts">
import { computed, ref } from 'vue';
import { autoSolve, formatDuration, reshuffle, settings, ui } from '../core/store';
import { playSnap } from '../core/sfx';

const emit = defineEmits<{
  (e: 'open-settings', tab: 'image' | 'grid' | 'options'): void;
}>();

const pct = computed(() => Math.round(ui.progress * 100));
const R = 15.5;
const CIRC = 2 * Math.PI * R;
const dash = computed(() => {
  const len = Math.max(0, Math.min(1, ui.progress)) * CIRC;
  return `${len.toFixed(2)} ${(CIRC - len).toFixed(2)}`;
});

const fullscreen = ref(false);

async function toggleFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
    fullscreen.value = !!document.fullscreenElement;
  } catch {
    /* 某些浏览器/嵌入式环境不允许 */
  }
}

function toggle(key: 'showGhost' | 'showGrid' | 'sound'): void {
  settings[key] = !settings[key];
}
</script>

<template>
  <header class="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start gap-2 p-3">
    <div class="panel pointer-events-auto flex items-center gap-3 px-3 py-2">
      <span
        class="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-abyss-950 shadow-lg shadow-amber-500/20"
      >
        <svg viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.9">
          <path d="M12 4h8v8h-8z" />
          <path d="M4 4h8v8H4z" />
          <path d="M4 12h8v8H4z" />
          <path d="M12 12h8v8h-8z" />
        </svg>
      </span>
      <span class="leading-tight">
        <span class="block text-[15px] font-semibold tracking-wide text-white">Tessera</span>
        <span class="block text-[11px] tracking-[0.2em] text-slate-400">拼图工坊</span>
      </span>
    </div>

    <div class="panel pointer-events-auto flex items-center gap-4 px-4 py-2">
      <span class="relative grid h-10 w-10 place-items-center">
        <svg viewBox="0 0 40 40" class="h-10 w-10 -rotate-90">
          <circle cx="20" cy="20" :r="R" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="4" />
          <circle
            cx="20"
            cy="20"
            :r="R"
            fill="none"
            stroke="url(#ring)"
            stroke-width="4"
            stroke-linecap="round"
            :stroke-dasharray="dash"
            class="transition-[stroke-dasharray] duration-300"
          />
          <defs>
            <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#fcd34d" />
              <stop offset="100%" stop-color="#38bdf8" />
            </linearGradient>
          </defs>
        </svg>
        <span class="absolute text-[10px] font-semibold text-slate-200">{{ pct }}%</span>
      </span>
      <span class="flex flex-col gap-0.5 text-[11px] leading-tight text-slate-400">
        <span><span class="text-slate-200">{{ ui.pieces }}</span> 块 · 已连 <span class="text-slate-200">{{ ui.groups }}</span> 组</span>
        <span><span class="text-slate-200">{{ formatDuration(ui.elapsedMs) }}</span> · <span class="text-slate-200">{{ ui.moves }}</span> 步</span>
      </span>
      <span class="hidden max-w-[9rem] truncate text-[11px] text-slate-400 sm:block">{{ ui.label }}</span>
    </div>

    <div class="panel pointer-events-auto ml-auto flex items-center gap-1 p-1.5">
      <button
        class="btn btn-icon"
        :class="{ 'chip-on': settings.showGhost }"
        title="显示底板虚影（更容易定位）"
        @click="toggle('showGhost')"
      >
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7">
          <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>
      <button
        class="btn btn-icon"
        :class="{ 'chip-on': settings.showGrid }"
        title="显示分块参考线"
        @click="toggle('showGrid')"
      >
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7">
          <path d="M4 4h16v16H4z" />
          <path d="M9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16" />
        </svg>
      </button>
      <button
        class="btn btn-icon"
        :class="{ 'chip-on': settings.sound }"
        title="音效"
        @click="toggle('sound')"
      >
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7">
          <path d="M11 5 6.5 9H3v6h3.5L11 19z" />
          <path v-if="settings.sound" d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path v-else d="M16 9.5l4 5M20 9.5l-4 5" />
        </svg>
      </button>

      <span class="mx-1 h-5 w-px bg-white/10" />

      <button class="btn" title="换一张图（支持拖入图片）" @click="emit('open-settings', 'image')">
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <circle cx="8.5" cy="9.5" r="1.6" />
          <path d="m4 17 5-5 4.5 4.5L17 13l3 3" />
        </svg>
        <span class="hidden sm:inline">换图</span>
      </button>
      <button class="btn" title="自定义网格与参数" @click="emit('open-settings', 'grid')">
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7">
          <path d="M4 6h16M4 12h16M4 18h16" />
          <circle cx="9" cy="6" r="2" fill="currentColor" stroke="none" />
          <circle cx="15" cy="12" r="2" fill="currentColor" stroke="none" />
          <circle cx="8" cy="18" r="2" fill="currentColor" stroke="none" />
        </svg>
        <span class="hidden sm:inline">{{ settings.cols }}×{{ settings.rows }}</span>
      </button>
      <button class="btn" title="重新打散" @click="reshuffle()">
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7">
          <path d="M16 3h5v5" />
          <path d="M4 20 21 3" />
          <path d="M21 16v5h-5" />
          <path d="m15 15 6 6M4 4l5 5" />
        </svg>
        <span class="hidden sm:inline">打散</span>
      </button>
      <button class="btn" title="一键拼好（演示）" @click="autoSolve(); playSnap()">
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7">
          <path d="m12 3 1.9 4.6L18.5 9l-4.6 1.9L12 15.5l-1.9-4.6L5.5 9l4.6-1.4z" />
          <path d="M18 16.5 18.9 19l2.5.9-2.5.9-.9 2.5-.9-2.5-2.5-.9 2.5-.9z" />
        </svg>
        <span class="hidden md:inline">自动</span>
      </button>
      <button class="btn btn-icon" title="全屏" @click="toggleFullscreen">
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7">
          <path v-if="!fullscreen" d="M4 9V4h5M20 15v5h-5M15 4h5v5M9 20H4v-5" />
          <path v-else d="M9 4v5H4M15 20v-5h5M20 9h-5V4M4 15h5v5" />
        </svg>
      </button>
      <button class="btn" title="设置" @click="emit('open-settings', 'options')">
        <svg viewBox="0 0 24 24" class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="1.7">
          <circle cx="12" cy="12" r="3" />
          <path
            d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4a1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 2.6 14H2.4a2 2 0 1 1 0-4h.2A1.7 1.7 0 0 0 4.3 7a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 2.6h.1A2 2 0 0 1 11 .8h2a2 2 0 0 1 1.9 1.8v.2a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a2 2 0 0 1 0 4h-.2a1.7 1.7 0 0 0-1.5 1.1Z"
          />
        </svg>
      </button>
    </div>
  </header>
</template>
