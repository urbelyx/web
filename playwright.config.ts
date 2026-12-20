import { defineConfig } from '@playwright/test';

// Проверка панели в браузере на выдуманных ответах ядра (tests/e2e/mock.ts): ядро не нужно.
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  use: { baseURL: 'http://127.0.0.1:5199', trace: 'off', locale: 'ru-RU', timezoneId: 'Asia/Yekaterinburg' },
  webServer: { command: 'npx vite build --logLevel warn && npx vite preview --port 5199 --strictPort --host 127.0.0.1', url: 'http://127.0.0.1:5199', reuseExistingServer: true },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
