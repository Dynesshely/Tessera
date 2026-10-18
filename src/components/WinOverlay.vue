<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { formatDuration, reshuffle, ui } from '../core/store';

const emit = defineEmits<{ (e: 'open-image'): void }>();

const dismissed = ref(false);
watch(
  () => ui.status,
  (status) => {
    if (status === 'solved') dismissed.value = false;
  },
);

const show = computed(() => ui.status === 'solved' && !dismissed.value);
</script>

<template>
  <Transition
    enter-active-class="transition duration-300 ease-out"
    enter-from-class="opacity-0"
    enter-to-class="opacity-100"
    leave-active-class="transition duration-200 ease-in"
    leave-from-class="opacity-100"
    leave-to-class="opacity-0"
  >
    <div v-if="show" class="fixed inset-0 z-40 grid place-items-center bg-abyss-950/55 p-4 backdrop-blur-sm" @click.self="dismissed = true">
      <div class="panel animate-pop w-full max-w-sm p-6 text-center">
        <span
          class="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 text-abyss-950 shadow-xl shadow-amber-500/25"
        >
          <svg viewBox="0 0 24 24" class="h-7 w-7" fill="none" stroke="currentColor" stroke-width="2">
            <path d="m5 13 4 4L19 7" />
          </svg>
        </span>
        <h2 class="text-shimmer mt-4 text-2xl font-semibold tracking-wide">拼好了</h2>
        <p class="mt-1 text-[12px] text-slate-400">{{ ui.label }} · {{ ui.pieces }} 块</p>

        <dl class="mt-5 grid grid-cols-3 gap-2 text-center">
          <div class="rounded-xl border border-white/10 bg-white/5 px-2 py-3">
            <dt class="text-[10px] tracking-wider text-slate-400">用时</dt>
            <dd class="text-[15px] font-semibold text-slate-100">{{ formatDuration(ui.elapsedMs) }}</dd>
          </div>
          <div class="rounded-xl border border-white/10 bg-white/5 px-2 py-3">
            <dt class="text-[10px] tracking-wider text-slate-400">步数</dt>
            <dd class="text-[15px] font-semibold text-slate-100">{{ ui.moves }}</dd>
          </div>
          <div class="rounded-xl border border-white/10 bg-white/5 px-2 py-3">
            <dt class="text-[10px] tracking-wider text-slate-400">块数</dt>
            <dd class="text-[15px] font-semibold text-slate-100">{{ ui.pieces }}</dd>
          </div>
        </dl>

        <div class="mt-5 flex flex-col gap-2">
          <button class="btn btn-primary" @click="reshuffle(); dismissed = true">再来一局（重新打散）</button>
          <button class="btn" @click="dismissed = true">看成品</button>
          <button class="btn" @click="emit('open-image')">换一张图</button>
        </div>
      </div>
    </div>
  </Transition>
</template>
