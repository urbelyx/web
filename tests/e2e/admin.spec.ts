import { expect, test } from '@playwright/test';
import { mockAdmin } from './mockAdmin';

const ALL = ['tasks.view', 'people.view', 'people.manage', 'services.view', 'duty.manage', 'settings.manage'];

test('меню только по правам', async ({ page }) => {
  await mockAdmin(page, ['tasks.view', 'services.view']);
  await page.goto('/');
  const nav = page.getByRole('navigation');
  await expect(nav.getByRole('link', { name: 'Заявки' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Дежурства' })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Сотрудники' })).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Службы и сроки' })).toHaveCount(0);
});

test('сотрудники: добавить и выдать вход, пароль показан один раз', async ({ page }) => {
  const m = await mockAdmin(page, ALL);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/people');
  await expect(page.getByRole('heading', { name: /Сотрудники/ })).toBeVisible();
  await page.getByRole('button', { name: 'Добавить сотрудника' }).click();
  await page.getByLabel('Фамилия, имя, отчество').fill('Новикова О. П.');
  await page.getByLabel('Добавить службу').selectOption({ label: 'ЖЭУ № 1' });
  await page.getByRole('button', { name: 'Добавить', exact: true }).click();
  expect(m.calls.find((c) => c.method === 'POST' && c.path === '/people')?.body)
    .toEqual({ name: 'Новикова О. П.', roles: ['worker'], memberships: [{ serviceId: 's1', position: 'worker' }] });
  await expect(page.getByLabel('Фамилия, имя, отчество')).toHaveValue('Новикова О. П.');
  await page.getByLabel(/Логин/).fill('novikova.o');
  await page.getByRole('button', { name: 'Выдать вход' }).click();
  await expect(page.getByText('Передайте сотруднику')).toBeVisible();
  const put = m.calls.find((c) => c.method === 'PUT')?.body as { login: string; temporaryPassword: string };
  expect(put.login).toBe('novikova.o');
  expect(put.temporaryPassword).toMatch(/^[a-z2-9]{12}$/);
  await page.screenshot({ path: 'test-results/shots/sotrudniki-1366.png' });
});

test('дежурства: смена на сегодня видна, добавить смену через полночь', async ({ page }) => {
  const m = await mockAdmin(page, ALL);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/duty');
  await expect(page.locator('.shift.now').first()).toContainText('Петров А. С.');
  await page.getByLabel('С', { exact: true }).fill('20:00');
  await page.getByLabel('До', { exact: true }).fill('08:00');
  await expect(page.getByText('Смена закончится на следующий день')).toBeVisible();
  await page.getByRole('button', { name: 'Добавить', exact: true }).click();
  const b = m.calls.find((c) => c.method === 'POST')?.body as { startsAt: string; endsAt: string };
  expect(Date.parse(b.endsAt) - Date.parse(b.startsAt)).toBe(12 * 3600_000);
  await page.screenshot({ path: 'test-results/shots/dezhurstva-1366.png' });
});

test('службы и сроки: срок вида работ в часах уходит в минутах', async ({ page }) => {
  const m = await mockAdmin(page, ALL);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/services');
  await page.getByLabel('Срок, часов').fill('24');
  await page.getByRole('button', { name: 'Сохранить' }).click();
  expect(m.calls.find((c) => c.method === 'PATCH' && c.path === '/work-types/w1')?.body).toEqual({ dueMinutes: 1440, serviceId: null });
  await page.screenshot({ path: 'test-results/shots/sluzhby-1366.png' });
});

test('дома и участки: участок дома меняется, остальные остаются', async ({ page }) => {
  const m = await mockAdmin(page, ALL);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/houses');
  await page.getByLabel('Участок').nth(1).selectOption({ label: 'Аварийная' });
  await page.getByRole('button', { name: 'Сохранить' }).click();
  const put = m.calls.find((c) => c.method === 'PUT' && c.path === '/houses/services')?.body as { items: unknown[] };
  expect(put.items).toEqual([{ houseId: 'h1', serviceId: 's1' }, { houseId: 'h9', serviceId: 's1' }, { houseId: 'h2', serviceId: 's2' }]);
});

test('оповещения: черновик виден, жителям ничего не уходит', async ({ page }) => {
  await mockAdmin(page, ALL);
  await page.goto('/#/notices');
  await expect(page.getByText('Плановое отключение ГВС')).toBeVisible();
  await expect(page.getByText('Жителям пока ничего не отправляется')).toBeVisible();
});
