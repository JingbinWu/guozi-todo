import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Tauri 会以固定端口加载前端，因此 strictPort 必须开启。
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: '127.0.0.1',
    watch: { ignored: ['**/src-tauri/**'] },
  },
  build: {
    target: 'chrome110',
    rollupOptions: {
      input: {
        main: 'index.html',
        quickadd: 'quickadd.html',
        desktop: 'desktop.html',
      },
    },
  },
});
