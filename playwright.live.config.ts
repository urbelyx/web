import { defineConfig } from '@playwright/test';

// Живая проверка панели на тестовом сервере. Адрес и проверочная учётка — только из переменных окружения:
// LIVE_URL (например http://127.0.0.1:8090 через туннель), LIVE_LOGIN, LIVE_PASSWORD. В git и в лог не попадают.
export default defineConfig({
  testDir: 'tests/live',
  timeout: 60_000,
  workers: 1,
  use: { baseURL: process.env.LIVE_URL, trace: 'off', screenshot: 'off', locale: 'ru-RU', timezoneId: 'Asia/Yekaterinburg', viewport: { width: 1366, height: 768 } },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
