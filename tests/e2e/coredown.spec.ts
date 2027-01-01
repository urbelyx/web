import { expect, test, type Page } from '@playwright/test';
import { mockCore } from './mock';
import { mockSignals } from './mockSignals';

// Панель работает, а ядро выключено: Caddy перед ним отвечает 502 с пустым телом на любой запрос.
const OFF = { status: 502, headers: { 'Content-Length': '0' }, body: '' };
// Ядро живо, а база не отвечает: ядро само просит повторить (server, src/http/errors.ts).
const BUSY = { status: 503, headers: { 'Retry-After': '5' }, json: { code: 'busy', message: 'Сервер занят. Повторите через минуту' } };

async function coreOff(page: Page) {
  const off = (r: { fulfill: (x: typeof OFF) => Promise<void> }) => r.fulfill(OFF);
  await page.route('**/api/**', off);
  return () => page.unroute('**/api/**', off);
}
const loginForm = (page: Page) => page.getByLabel('Логин');

test('панель открыли при выключенном ядре: говорит, что связи нет, вход не теряет и сама оживает', async ({ page }) => {
  await page.clock.install();
  await mockCore(page);
  const on = await coreOff(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await expect(page.getByText('Нет связи с сервером. Пробуем снова…')).toBeVisible();
  await expect(loginForm(page)).toHaveCount(0);
  await page.screenshot({ path: 'test-results/shots/yadro-vyklyucheno-1366.png' });
  await on();
  await page.clock.runFor(61_000);
  await expect(page.getByRole('tab', { name: /Аварии/ })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('urbelyx.session'))).not.toBeNull();
});

test('ядро выключили, когда панель открыта: заявки на экране остаются, полоса говорит о сервере и уходит сама', async ({ page }) => {
  await page.clock.install();
  await mockCore(page);
  await mockSignals(page, []);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Аварии/ }).click();
  const row = page.locator('tr[data-id="t1"]');
  await expect(row).toBeVisible();
  const strip = page.getByRole('alert').filter({ hasText: 'Сервер не отвечает' });
  await page.clock.runFor(31_000);
  await expect(strip).toHaveCount(0);
  const on = await coreOff(page);
  await page.clock.runFor(120_000);
  await expect(strip).toBeVisible();
  await expect(row).toBeVisible();
  await expect(loginForm(page)).toHaveCount(0);
  await page.screenshot({ path: 'test-results/shots/yadro-propalo-1366.png' });
  await on();
  await page.clock.runFor(61_000);
  await expect(strip).toHaveCount(0);
  await expect(row).toBeVisible();
});

test('база не отвечает: назначение не выглядит сделанным, слова ядра видны, повтор с тем же ключом', async ({ page }) => {
  await mockCore(page);
  const keys: (string | undefined)[] = [];
  await page.route('**/api/tasks/t1/assign', (r) => { keys.push(r.request().headers()['idempotency-key']); return keys.length === 1 ? r.fulfill(BUSY) : r.fallback(); });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Аварии/ }).click();
  await page.locator('tr[data-id="t1"]').click();
  await page.getByRole('button', { name: 'Отдать исполнителю' }).click();
  await page.getByRole('radio', { name: /Хасанов/ }).check();
  await page.getByRole('button', { name: 'Отдать', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Сервер занят' })).toBeVisible();
  await expect(page.getByText(/^Отдано:/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Отдать', exact: true }).click();
  await expect(page.getByText(/^Отдано: Хасанов/)).toBeVisible();
  expect(keys[1]).toBe(keys[0]);
});
