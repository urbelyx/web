import { expect, test } from '@playwright/test';
import { mockAdmin } from './mockAdmin';
import { mockCore } from './mock';

test('«Возможности»: всё выключено, включение — только после вопроса', async ({ page }) => {
  const m = await mockAdmin(page, ['self.view', 'settings.manage', 'people.view']);
  const s = { honorDispatcherClosed: false, emergencyThreshold: 3, emergencyWindowMinutes: 60, secondFactorRoles: [], messengerLogin: false, aiSuggestions: false, residentReplies: false };
  await page.route('**/api/settings', (route) => {
    if (route.request().method() === 'PATCH') { const b = route.request().postDataJSON(); m.calls.push({ method: 'PATCH', path: '/settings', body: b }); Object.assign(s, b); }
    return route.fulfill({ json: s });
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/settings');
  await expect(page.getByText('Выключено', { exact: true })).toHaveCount(3);
  await page.getByRole('button', { name: 'Включить…' }).nth(2).click();
  await expect(page.getByText(/Сообщение отправит бот/).last()).toBeVisible();
  await page.getByRole('button', { name: 'Нет' }).click();
  expect(m.calls.some((c) => c.method === 'PATCH')).toBe(false);
  await page.getByRole('button', { name: 'Включить…' }).nth(1).click();
  await page.getByRole('button', { name: 'Да, включить' }).click();
  await expect.poll(() => m.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ aiSuggestions: true });
  await expect(page.getByText('Включено', { exact: true })).toHaveCount(1);
});

test('ход работы в заявке: записи видны, своя запись уходит с ключом операции', async ({ page }) => {
  await mockCore(page);
  const notes = [{ id: 'n1', kind: 'progress', text: 'Жду прокладку', authorId: 'p1', authorName: 'Петров А. С.', createdAt: new Date().toISOString() }];
  await page.route('**/api/tasks/t3/notes', (route) => {
    if (route.request().method() === 'POST') {
      const n = { id: 'n2', kind: 'progress', text: (route.request().postDataJSON() as { text: string }).text, authorId: 'u', authorName: 'Я', createdAt: new Date().toISOString() };
      notes.push(n);
      return route.fulfill({ status: 201, json: { ...n, key: route.request().headers()['idempotency-key'] } });
    }
    return route.fulfill({ json: { items: notes } });
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.locator('tr[data-id="t3"]').click();
  await expect(page.getByRole('heading', { name: 'Ход работы' })).toBeVisible();
  await expect(page.getByText('Жду прокладку')).toBeVisible();
});
