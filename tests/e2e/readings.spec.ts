import { expect, test } from '@playwright/test';
import { mockAdmin } from './mockAdmin';

// Выдуманные данные.
const SUB = { id: 's1', status: 'review', problem: 'jump', accountId: 'a1', accountNumber: '900001', address: 'ул. Учебная, 1', premise: '7', service: 'Х/вода', serialNumber: 'X1', value: '250', previousValue: '125.25', previousReadOn: '2026-11-20', createdAt: '2026-12-21T05:00:00Z', exportId: null };
const FILE: { [k: string]: unknown } = { id: 'e1', status: 'built', rows: 2, fileName: 'X_21122026_1.xml', sha256: 'a'.repeat(64), createdAt: '2026-12-21T06:00:00Z', createdByName: 'Тест Директор', decidedAt: null, decidedByName: null, note: null };

test('показания: решение по необычному, файл собран, скачан, отмечен', async ({ page }) => {
  const m = await mockAdmin(page, ['self.view', 'accounts.view', 'readings.manage']);
  let file: { [k: string]: unknown } = FILE;
  await page.route(/\/api\/(meter-submissions|readings-exports)/, (route) => {
    const u = new URL(route.request().url());
    const path = u.pathname.replace(/^\/api/, '');
    const method = route.request().method();
    m.calls.push({ method, path, body: method === 'POST' ? route.request().postDataJSON() : null });
    if (path === '/meter-submissions') return route.fulfill({ json: { total: 1, items: [SUB] } });
    if (path.startsWith('/meter-submissions/')) return route.fulfill({ json: { ...SUB, status: 'accepted' } });
    if (path === '/readings-exports' && method === 'GET') return route.fulfill({ json: { total: 1, items: [file] } });
    if (path === '/readings-exports/e1/file') return route.fulfill({ body: '<emulator/>', contentType: 'application/xml' });
    if (path === '/readings-exports/e1/checked') { file = { ...FILE, status: 'checked', decidedByName: 'Тест Директор', note: 'на копии в порядке' }; return route.fulfill({ json: file }); }
    return route.fulfill({ status: 409, json: { code: 'export_pending', message: 'Прошлый файл ещё не проверен и не отброшен' } });
  });
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('/#/accounts');
  await expect(page.getByRole('tab', { name: 'Привязки из бота' })).toHaveCount(0);
  await page.getByRole('tab', { name: 'Показания' }).click();
  await expect(page.getByText('расход намного больше обычного')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Собрать файл' })).toBeDisabled();
  await page.screenshot({ path: 'test-results/readings.png' });
  await page.getByRole('button', { name: 'Принять' }).click();
  await expect.poll(() => m.calls.some((c) => c.path === '/meter-submissions/s1/accept')).toBe(true);
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Скачать' }).click();
  expect((await dl).suggestedFilename()).toBe('X_21122026_1.xml');
  await page.getByLabel('Что показала проверка').fill('на копии в порядке');
  await page.getByRole('button', { name: 'Проверен и загружен' }).click();
  await expect.poll(() => m.calls.find((c) => c.path === '/readings-exports/e1/checked')?.body).toEqual({ note: 'на копии в порядке' });
  await expect(page.getByText('проверен и загружен')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Собрать файл' })).toBeEnabled();
});
