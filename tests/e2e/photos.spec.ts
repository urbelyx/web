import { expect, test } from '@playwright/test';
import { mockCore } from './mock';

declare const Buffer: { from(s: string, enc: string): Uint8Array };
// Пиксель 1×1 вместо настоящего снимка.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test('фото работника видны в карточке и открываются крупно; снимок идёт с ключом входа', async ({ page }) => {
  const m = await mockCore(page);
  Object.assign(m.tasks.find((x) => x.id === 't3')!, { photoCount: 2 });
  const auth: (string | undefined)[] = [];
  const sizes: (string | null)[] = [];
  await page.route('**/api/tasks/t3/photos**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/photos')) return route.fulfill({ json: { limit: 10, items: ['f1', 'f2'].map((id) => ({ id, taskId: 't3', authorId: 'p1',
      authorName: 'Петров А. С.', contentType: 'image/png', sizeBytes: 68, createdAt: new Date().toISOString() })) } });
    auth.push(route.request().headers().authorization);
    sizes.push(new URL(route.request().url()).searchParams.get('size'));
    return route.fulfill({ body: PNG as never, contentType: 'image/png', headers: { 'cache-control': 'no-store' } });
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.locator('tr[data-id="t3"]').click();
  await expect(page.getByRole('heading', { name: /Фото/ })).toContainText('2');
  await expect(page.getByRole('button', { name: /Открыть фото/ })).toHaveCount(2);
  expect(auth).toEqual(['Bearer x', 'Bearer x']);
  expect(sizes).toEqual(['small', 'small']);
  await page.getByRole('button', { name: 'Открыть фото 1' }).click();
  await expect(page.getByRole('dialog', { name: 'Фото к заявке' })).toContainText('Петров А. С.');
  await expect.poll(() => sizes).toEqual(['small', 'small', 'full']);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('без фото блока нет и снимки не запрашиваются', async ({ page }) => {
  const m = await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.locator('tr[data-id="t3"]').click();
  await expect(page.getByRole('heading', { name: 'История' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Фото/ })).toHaveCount(0);
  expect(m.calls.some((c) => c.path.includes('/photos'))).toBe(false);
});
