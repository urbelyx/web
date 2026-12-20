import { expect, test } from '@playwright/test';
import { mockCore } from './mock';

// Снимки на ширинах из DESIGN.md: ничего не вылезает вбок, на 1366×768 видно не меньше 7 строк.
for (const [w, h] of [[1920, 1080], [1512, 982], [1366, 768], [1100, 800]] as const) {
  test(`экран ${w}×${h}`, async ({ page }) => {
    await mockCore(page);
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    await page.getByRole('tab', { name: /Все/ }).click();
    await expect(page.locator('tbody tr[data-id]').first()).toBeVisible();
    const m = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      rows: [...document.querySelectorAll('tbody tr[data-id]')].filter((r) => r.getBoundingClientRect().bottom <= innerHeight).length,
    }));
    expect(m.overflow).toBeLessThanOrEqual(0);
    if (w === 1366) expect(m.rows).toBeGreaterThanOrEqual(7);
    await page.screenshot({ path: `test-results/shots/zayavki-${w}.png` });
  });
}

test('телефон: только ссылка на приложение', async ({ page }) => {
  await mockCore(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByText('Панель работает на компьютере')).toBeVisible();
});
