import { expect, test, type Page } from '@playwright/test';
import rights from '../../contract/rights.json' with { type: 'json' };
import { mockCore } from './mock';
import { mockAdmin } from './mockAdmin';

declare const process: { env: Record<string, string | undefined> };
// Вкладки на небольшом экране: слова и числа не наезжают на соседние, ряд не вылезает из своего места. Данные выдуманные.

/** Вкладки, чей текст не поместился в саму вкладку, и вкладки за краем ряда. Пусто — всё читается. */
const squeezed = (page: Page) => page.getByRole('tablist').evaluateAll((rows) => rows.flatMap((row) => {
  const edge = row.getBoundingClientRect();
  return [...row.querySelectorAll('button')].filter((b) => {
    const box = b.getBoundingClientRect();
    const words = document.createRange();
    words.selectNodeContents(b);
    const text = words.getBoundingClientRect();
    return text.left < box.left || text.right > box.right || box.right > edge.right || box.bottom > edge.bottom;
  }).map((b) => b.textContent);
}));

async function openMenu(page: Page) {
  await page.getByTitle('Развернуть меню').click();
  await expect(page.locator('.side')).toHaveCSS('width', '232px');
}

for (const [role, tabs] of [['chief', 8], ['dispatcher', 7]] as const) {
  test(`вкладки заявок не наезжают друг на друга: ${role}`, async ({ page }) => {
    const m = await mockCore(page);
    // Рабочий день: в работе больше ста заявок, и житель написал.
    const one = m.tasks.find((t) => t.id === 't6')!;
    m.tasks.push(...Array.from({ length: 120 }, (_, i) => ({ ...one, id: `x${i}`, number: 2000 + i })));
    Object.assign(one, { residentWaiting: true });
    const grants = rights.roles.find((r) => r.code === role)!.grants.map((g) => ({ ...g, serviceIds: ['s0', 's1', 's2', 's3'] }));
    await page.route('**/api/me', (r) => r.fulfill({ json: { userId: 'u', orgId: 'o', name: 'Проверка', roles: [role], memberships: [], grants } }));
    for (const width of [1100, 1280, 1366]) {
      await page.setViewportSize({ width, height: 768 });
      await page.goto('about:blank');
      await page.goto('/#/tasks');
      await expect(page.getByRole('tab', { name: /^Все\s?\d{3}$/ })).toBeVisible();
      await expect(page.getByRole('tab')).toHaveCount(tabs);
      expect(await squeezed(page)).toEqual([]);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/tabs-${role}-${width}.png` });
      await openMenu(page);
      expect(await squeezed(page)).toEqual([]);
    }
  });
}

test('во всех разделах вкладки целые, в шапке ряд не выше шапки', async ({ page }) => {
  await mockAdmin(page, rights.permissions.map((p) => p.code));
  // 1280 с раскрытым меню — самое тесное место для разделов; 760 — для вкладок в шапке рядом с поиском.
  for (const [width, menu, routes] of [[1280, true, ['signals', 'handovers', 'power', 'calls', 'outages', 'accounts', 'houses']], [760, false, ['accounts', 'houses']]] as const) {
    await page.setViewportSize({ width, height: 768 });
    await page.goto('/#/profile');
    if (menu) await openMenu(page);
    for (const route of routes) {
      await page.evaluate((r) => { window.location.hash = `/${r}`; }, route);
      await expect(page.getByRole('tab').first()).toBeVisible();
      expect(await squeezed(page), `${route}, ${width}`).toEqual([]);
      for (const row of await page.locator('.top [role=tablist]').all()) expect((await row.boundingBox())!.height, `${route}, ${width}`).toBeLessThan(60);
    }
  }
});

test('житель написал, и ряд вкладок стал в две строки: нажатие не открывает соседнюю заявку', async ({ page }) => {
  const m = await mockCore(page);
  await page.setViewportSize({ width: 1280, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /^Все/ }).click();
  await page.locator('tr[data-id="t1"]').click();
  const row = page.getByRole('tablist');
  const before = (await row.boundingBox())!.height;
  const aim = page.locator('tr[data-id]').nth(3);
  const id = await aim.getAttribute('data-id');
  const b = (await aim.boundingBox())!;
  Object.assign(m.tasks.find((t) => t.id === 't20')!, { residentWaiting: true });
  await expect.poll(async () => (await row.boundingBox())!.height, { timeout: 25_000, intervals: [50] }).toBeGreaterThan(before + 20);
  // Туда, где заявка была: теперь под указателем соседняя.
  await page.mouse.click(b.x + 200, b.y + 8);
  await expect(page.locator('tr.on')).toHaveAttribute('data-id', 't1');
  await aim.click();
  await expect(page.locator('tr.on')).toHaveAttribute('data-id', id!);
});
