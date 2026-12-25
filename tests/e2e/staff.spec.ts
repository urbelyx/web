import { expect, test, type Page } from '@playwright/test';
import { mockAdmin } from './mockAdmin';

const ALL = ['self.view', 'tasks.view', 'people.view', 'services.view', 'duty.manage', 'journal.view'];

async function withStaff(page: Page, grants = ALL) {
  const m = await mockAdmin(page, grants);
  const now = Date.now();
  const absences = [{ id: 'a1', personId: 'p1', personName: 'Петров А. С.', kind: 'vacation', startsAt: new Date(now - 86_400_000).toISOString(),
    endsAt: new Date(now + 5 * 86_400_000).toISOString(), createdAt: new Date().toISOString() }];
  await page.route('**/api/absences**', (route) => {
    const r = route.request();
    const path = new URL(r.url()).pathname;
    m.calls.push({ method: r.method(), path, body: r.postDataJSON?.() ?? null });
    if (r.method() === 'POST') return route.fulfill({ status: 201, json: { ...r.postDataJSON(), id: 'a2', personName: 'Хасанов Т. М.', createdAt: '' } });
    if (r.method() === 'DELETE') { absences.splice(0, 1); return route.fulfill({ status: 204 }); }
    return route.fulfill({ json: { items: absences } });
  });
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

test('отсутствия: видно, кто сейчас отсутствует; отметить и убрать', async ({ page }) => {
  const m = await withStaff(page);
  await page.goto('/#/absences');
  const row = page.locator('tr', { hasText: 'Петров А. С.' });
  await expect(row).toContainText('Отпуск');
  await expect(row).toContainText('сейчас');
  await page.getByLabel('Кто').selectOption({ label: 'Хасанов Т. М.' });
  await page.getByLabel('Причина').selectOption('sick');
  await page.getByLabel('С', { exact: true }).fill('2026-12-21');
  await page.getByLabel('По (включительно)').fill('2026-12-23');
  await page.getByRole('button', { name: 'Отметить' }).click();
  // Дни — по часам браузера: с полуночи первого дня до полуночи после последнего.
  const [a, b] = await page.evaluate(() => [new Date('2026-12-21T00:00').toISOString(), new Date('2026-12-24T00:00').toISOString()]);
  await expect.poll(() => m.calls.find((c) => c.method === 'POST' && c.path === '/api/absences')?.body).toMatchObject({ personId: 'p2', kind: 'sick', startsAt: a, endsAt: b });
  await row.getByRole('button', { name: 'Убрать' }).click();
  await row.getByRole('button', { name: 'Да, убрать' }).click();
  await expect.poll(() => m.calls.some((c) => c.method === 'DELETE' && c.path === '/api/absences/a1')).toBe(true);
});

test('отсутствия: без права duty.manage только просмотр', async ({ page }) => {
  await withStaff(page, ['self.view', 'tasks.view', 'services.view']);
  await page.goto('/#/absences');
  await expect(page.locator('tr', { hasText: 'Петров А. С.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Отметить' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Убрать' })).toHaveCount(0);
});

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
