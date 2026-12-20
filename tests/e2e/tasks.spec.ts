import { expect, test } from '@playwright/test';
import { mockCore } from './mock';

test('вход: логин и пароль уходят в ядро, затем список', async ({ page }) => {
  const m = await mockCore(page, { signedIn: false });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByLabel('Логин').fill('disp.test');
  await page.getByLabel('Пароль').fill('пароль-для-проверки');
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByRole('tab', { name: /Нужен человек/ })).toBeVisible();
  const login = m.calls.find((c) => c.path === '/auth/login');
  expect(login?.body).toMatchObject({ login: 'disp.test', client: 'web' });
});

test('диспетчер разбирает заявку без темы в два нажатия', async ({ page }) => {
  const m = await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await expect(page.getByRole('tab', { name: /Нужен человек/ })).toHaveAttribute('aria-selected', 'true');
  await page.locator('tr[data-id="t3"]').click();
  await page.getByRole('button', { name: 'Засор канализации' }).click();
  await page.getByRole('button', { name: /^Передать/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Передано' })).toBeVisible();
  const call = m.calls.find((c) => c.path === '/tasks/t3/classify');
  expect(call?.body).toEqual({ workTypeId: 'w2' });
});

test('отдать исполнителю и отменить с причиной', async ({ page }) => {
  const m = await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Аварии/ }).click();
  await page.locator('tr[data-id="t1"]').click();
  await page.getByRole('button', { name: 'Отдать исполнителю' }).click();
  await page.getByRole('button', { name: 'Отдать', exact: true }).click();
  expect(m.calls.find((c) => c.path === '/tasks/t1/assign')?.body).toEqual({ assigneeId: 'p1' });
  await page.locator('tr[data-id="t2"]').click();
  await page.getByRole('button', { name: 'Отменить', exact: true }).click();
  await page.getByLabel('Ошибка при вводе').check();
  await page.getByRole('button', { name: 'Отменить заявку' }).click();
  expect(m.calls.find((c) => c.path === '/tasks/t2/cancel')?.body).toEqual({ reason: 'Ошибка при вводе' });
});

test('тихие заявки не видны, о них одна строка', async ({ page }) => {
  await mockCore(page);
  await page.goto('/');
  await page.getByRole('tab', { name: /Все/ }).click();
  await expect(page.locator('tr[data-id="t40"]')).toHaveCount(0);
  await expect(page.getByText('Старые заявки из СТЭК до запуска разбора (1)')).toBeVisible();
});

test('нет связи с ядром — понятное сообщение', async ({ page }) => {
  await mockCore(page, { fail: true });
  await page.goto('/');
  await expect(page.getByText('Нет связи с сервером')).toBeVisible();
});
