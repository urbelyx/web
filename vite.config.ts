import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Панель и ядро отдаются с одного адреса: /api/* уходит в ядро без приставки /api.
// Для разработки ядро ищется на CORE_URL (по умолчанию локальное ядро на 3100).
const core = process.env.CORE_URL ?? 'http://127.0.0.1:3100';

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': { target: core, rewrite: (p) => p.replace(/^\/api/, '') } } },
  build: { sourcemap: false },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
