import { expect, test, type Page } from '@playwright/test';
import { mockAdmin } from './mockAdmin';

const ALL = ['self.view', 'tasks.view', 'people.view', 'services.view', 'duty.manage', 'journal.view'];

async function withStaff(page: Page, grants = ALL) {
  const m = await mockAdmin(page, grants);
  await page.route('**/api/journal**', (route) => {
    const u = new URL(route.request().url());
    m.calls.push({ method: 'GET', path: `${u.pathname}${u.search}`, body: null });
    const page2 = u.searchParams.get('cursor') === 'c2';
    return route.fulfill({ json: { nextCursor: page2 ? null : 'c2', items: page2
      ? [{ id: 'j3', at: '2026-12-19T08:00:00Z', actorId: null, actorName: null, action: 'tasks.escalated', objectType: 'task', taskNumber: 1401, details: { level: 1 } }]
      : [{ id: 'j1', at: '2026-12-20T08:00:00Z', actorId: 'p1', actorName: 'Петров А. С.', action: 'tasks.assign', objectType: 'task', taskNumber: 1402, details: { deputyIn: ['s1'] } },
        { id: 'j2', at: '2026-12-20T07:00:00Z', actorId: 'p1', actorName: 'Петров А. С.', action: 'auth.login', objectType: 'person', taskNumber: null, details: { client: 'web' } }] } });
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  return m;
}

test('журнал: записи словами, отбор по заявке, «Показать ещё»', async ({ page }) => {
  const m = await withStaff(page);
  await page.goto('/#/journal');
  await expect(page.locator('tbody tr').first()).toContainText('Заявка отдана');
  await expect(page.locator('tbody tr').first()).toContainText('как заместитель начальника: ЖЭУ № 1');
  await expect(page.locator('tbody tr').nth(1)).toContainText('Вошёл');
  await expect(page.locator('tbody tr').nth(1)).toContainText('панель');
  await page.getByRole('button', { name: 'Показать ещё' }).click();
  await expect(page.locator('tbody tr').nth(2)).toContainText('Не взяли вовремя, поднята');
  await expect(page.locator('tbody tr').nth(2)).toContainText('программа');
  await page.getByLabel('Номер заявки').fill('№1401');
  await expect.poll(() => m.calls.some((c) => c.path.includes('taskNumber=1401'))).toBe(true);
  await page.getByLabel('Раздел').selectOption('tasks');
  await expect.poll(() => m.calls.some((c) => c.path.includes('action=tasks'))).toBe(true);
});
