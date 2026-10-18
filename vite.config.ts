import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

/** 固定端口：dev 52750 / preview 52751（0.0.0.0，局域网可访问） */
const DEV_PORT = 52750;
const PREVIEW_PORT = 52751;

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: DEV_PORT,
    strictPort: true,
  },
  preview: {
    host: '0.0.0.0',
    port: PREVIEW_PORT,
    strictPort: true,
  },
  plugins: [
    vue(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/tessera-192.png', 'icons/tessera-512.png'],
      manifest: {
        name: 'Tessera · 多图拼接',
        short_name: 'Tessera',
        description: '多图拼接工具：预置/自定义网格把多张图片拼成一张，本地处理、断网可用',
        lang: 'zh-CN',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#070b16',
        theme_color: '#0b1020',
        icons: [
          { src: 'icons/tessera-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/tessera-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/tessera-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,webp,woff2}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
  },
});
