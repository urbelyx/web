import { expect, test, type Page } from '@playwright/test';
import { mockAdmin } from './mockAdmin';

// Выдуманные данные. Адрес длинный: раньше на 1280 от него не оставалось ничего.
const LINK = { id: 'l1', status: 'pending', method: null, reason: 'phone_removed', accountId: 'a1', accountNumber: '900001', address: 'ул. Героя Учебного Проспекта, 101/2', premise: '147', residentName: 'Константин', createdAt: '2026-12-21T05:00:00Z', decidedAt: null };
const READING = { id: 'r1', status: 'review', accountId: 'a1', accountNumber: '900001', address: 'ул. Героя Учебного Проспекта, 101/2', premise: '147', service: 'Х/вода', serialNumber: 'X12345', value: '1125.25', previousValue: '100.5', previousReadOn: '2026-11-20', problem: 'jump', createdAt: '2026-12-21T05:00:00Z' };

async function open(page: Page, width: number, menu: boolean) {
  await mockAdmin(page, ['self.view', 'accounts.view', 'accounts.confirm', 'readings.manage']);
  await page.route(/\/api\/account-links/, (r) => r.fulfill({ json: { total: 1, items: [LINK] } }));
  await page.route(/\/api\/meter-submissions/, (r) => r.fulfill({ json: { total: 1, items: [READING] } }));
  await page.route(/\/api\/readings-exports/, (r) => r.fulfill({ json: { total: 0, items: [] } }));
  await page.setViewportSize({ width, height: 800 });
  await page.goto('/#/accounts');
  if (menu) await page.getByTitle('Развернуть меню').click();
}

for (const [width, menu] of [[1100, false], [1280, false], [1280, true], [1366, false], [1512, false], [1920, false]] as const) {
  test(`«Жители», ${width}${menu ? ', меню развёрнуто' : ''}: адрес читается в привязках и показаниях`, async ({ page }) => {
    await open(page, width, menu);
    for (const tab of ['Привязки из бота', 'Показания']) {
      await page.getByRole('tab', { name: tab }).click();
      const cell = page.locator('td', { hasText: 'Учебного' });
      await expect(cell).toBeVisible();
      await page.screenshot({ path: `test-results/widths-${tab}-${width}${menu ? '-menu' : ''}.png` });
      // Адрес внутри своей колонки, колонка не уже 160: улица и дом читаются, соседняя колонка на них не наезжает.
      expect((await cell.boundingBox())!.width).toBeGreaterThanOrEqual(160);
      expect(await cell.locator('button').evaluate((b) => b.getBoundingClientRect().right <= b.closest('td')!.getBoundingClientRect().right)).toBe(true);
      expect(await page.locator('.mainc').evaluate((m) => [...m.querySelectorAll('td .btn')].every((b) => b.getBoundingClientRect().right <= m.getBoundingClientRect().right))).toBe(true);
    }
  });
}

test('узкое окно: пустая карточка не закрывает список, открытая закрывается', async ({ page }) => {
  await open(page, 1100, false);
  const card = page.getByRole('complementary', { name: 'Карточка жителя' });
  await expect(card).not.toBeInViewport();
  await page.route('**/api/accounts/a1', (r) => r.fulfill({ status: 404, json: { code: 'not_found', message: 'Счёт не найден' } }));
  await page.getByRole('tab', { name: 'Привязки из бота' }).click();
  await page.getByRole('button', { name: /Учебного/ }).click();
  await expect(card).toBeInViewport();
  await card.getByRole('button', { name: '×' }).click();
  await expect(card).not.toBeInViewport();
  await page.getByRole('button', { name: /Учебного/ }).click();
  await expect(card).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(card).not.toBeInViewport();
});
