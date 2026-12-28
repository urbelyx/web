import { expect, test } from '@playwright/test';
import { mockCore } from './mock';

// Работник открыл панель: ядро отдаёт ему только его заявки. Очередь службы и чужие заявки панель у ядра не просит,
// поэтому данных жителя до принятия здесь нет; отозванная заявка исчезает без пустых строк.
const GRANTS = [['self.view', 'own'], ['tasks.view', 'own'], ['tasks.complete', 'own'], ['services.view', 'service']];
const ME = { userId: 'p1', orgId: 'o', name: 'Петров А. С.', roles: ['worker'], grants: GRANTS.map(([permission, scope]) => ({ permission, scope, ...(scope === 'service' && { serviceIds: ['s1'] }) })),
  memberships: [{ serviceId: 's1', serviceName: 'ЖЭУ № 1', position: 'worker' }] };

test('работник видит только свои заявки; заявку передали — она ушла с экрана', async ({ page }) => {
  const m = await mockCore(page);
  m.tasks = m.tasks.filter((t) => t.id === 't1').map((t) => ({ ...t, assigneeId: 'p1', status: 'assigned', needsAttention: false }) as unknown as typeof t);
  await page.route('**/api/me', (r) => r.fulfill({ json: ME }));
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('tab', { name: /^Все/ }).click();
  await expect(page.locator('tr[data-id]')).toHaveCount(1);
  await expect(page.getByRole('tab', { name: /Не назначены/ })).toHaveCount(0);
  await expect(page.getByLabel('Карточка заявки').getByRole('button', { name: 'Отдать исполнителю' })).toHaveCount(0);
  expect(m.calls.filter((c) => c.path === '/people' || c.path === '/tasks/workload')).toEqual([]);

  m.tasks = [];
  await page.reload();
  await page.getByRole('tab', { name: /^Все/ }).click();
  await expect(page.locator('tr[data-id]')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText(/undefined|null|NaN/);
  expect(errors).toEqual([]);
});
