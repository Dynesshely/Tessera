import { createApp } from 'vue';
import { registerSW } from 'virtual:pwa-register';
import App from './App.vue';
import './style.css';

createApp(App).mount('#app');
document.getElementById('boot')?.remove();

// Service Worker 只在生产构建中注册（dev 由 Vite 提供 HMR，不需要 SW）。
if (import.meta.env.PROD) {
  registerSW({ immediate: true });
}
