import { expect, test } from '@playwright/test';
import { mockAdmin } from './mockAdmin';

test('сотрудник: не на связи, специальности, передать все заявки, проверка уведомлений, отвязать MAX', async ({ page }) => {
  const m = await mockAdmin(page, ['self.view', 'tasks.view', 'people.view', 'people.manage']);
  await page.route(/\/api\/people\/(specialties|p1\/(availability|specialties|tasks\/reassign|push-test|messenger\/max))$/, (route) => {
    const r = route.request();
    const path = new URL(r.url()).pathname.replace(/^\/api/, '');
    m.calls.push({ method: r.method(), path, body: r.postDataJSON?.() ?? null });
    if (path === '/people/specialties') return route.fulfill({ json: { items: [{ code: 'plumber', title: 'Сантехник' }, { code: 'electrician', title: 'Электрик' }] } });
    if (path.endsWith('/reassign')) return route.fulfill({ json: { moved: [{ taskId: 't1', number: 41 }], skipped: [{ taskId: 't2', number: 42, reason: 'получатель не в службе заявки' }] } });
    if (path.endsWith('/push-test')) return route.fulfill({ status: 202, json: { devices: 1 } });
    if (r.method() === 'DELETE') return route.fulfill({ status: 204 });
    return route.fulfill({ json: {} });
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/people');
  await page.getByText('Петров А. С.').first().click();
  const card = page.getByRole('complementary', { name: 'Карточка сотрудника' });
  await card.getByRole('button', { name: 'Отметить: не на связи' }).click();
  await expect.poll(() => m.calls.find((c) => c.path === '/people/p1/availability')?.body).toEqual({ availability: 'offline' });
  await card.getByLabel('Электрик').check();
  await card.getByRole('button', { name: 'Сохранить специальности' }).click();
  await expect.poll(() => m.calls.find((c) => c.path === '/people/p1/specialties')?.body).toEqual({ specialties: ['electrician'] });
  await card.getByLabel('Кому передать заявки').selectOption({ label: 'Хасанов Т. М.' });
  await card.getByRole('button', { name: 'Передать все его заявки' }).click();
  await card.getByRole('button', { name: 'Да, передать' }).click();
  await expect(card.getByRole('status').filter({ hasText: 'Передано' })).toContainText('№41');
  await expect(card.getByRole('status').filter({ hasText: 'Передано' })).toContainText('№42 получатель не в службе заявки');
  expect(m.calls.find((c) => c.path === '/people/p1/tasks/reassign')?.body).toEqual({ targetId: 'p2' });
  await card.getByRole('button', { name: 'Проверить уведомления на телефоне' }).click();
  await expect(card.getByText(/Спросите, пришло ли/)).toBeVisible();
  await card.getByRole('button', { name: 'Отвязать MAX' }).click();
  await card.getByRole('button', { name: 'Да, отвязать' }).click();
  await expect.poll(() => m.calls.some((c) => c.method === 'DELETE' && c.path === '/people/p1/messenger/max')).toBe(true);
});
