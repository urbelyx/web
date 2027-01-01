import { expect, test, type Page } from '@playwright/test';
import { mockCore } from './mock';

// Вместо ядра ответил сервер перед ним, да ещё пустым телом. Раньше панель писала «Отдано», хотя ничего не записано.
const EMPTY = { status: 502, headers: { 'Content-Length': '0' }, body: '' };
const MAYBE = 'Действие могло уже записаться';
const alert = (page: Page) => page.getByRole('alert').filter({ hasText: MAYBE });

async function give(page: Page) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Аварии/ }).click();
  await page.locator('tr[data-id="t1"]').click();
  await page.getByRole('button', { name: 'Отдать исполнителю' }).click();
  await page.getByRole('radio', { name: /Хасанов/ }).check();
  await page.getByRole('button', { name: 'Отдать', exact: true }).click();
}

test('назначение без ответа ядра: «Отдано» не пишем, повтор идёт с тем же ключом', async ({ page }) => {
  await mockCore(page);
  const keys: (string | undefined)[] = [];
  await page.route('**/api/tasks/t1/assign', (r) => { keys.push(r.request().headers()['idempotency-key']); return keys.length === 1 ? r.fulfill(EMPTY) : r.fallback(); });
  await give(page);
  await expect(alert(page)).toBeVisible();
  await expect(page.getByText(/^Отдано:/)).toHaveCount(0);
  await page.screenshot({ path: 'test-results/shots/net-otveta-1366.png' });
  await page.getByRole('button', { name: 'Отдать', exact: true }).click();
  await expect(page.getByText(/^Отдано: Хасанов/)).toBeVisible();
  expect(keys).toHaveLength(2);
  expect(keys[1]).toBe(keys[0]);
});

test('ядро зависло: через полминуты кнопка снова живая и сказано, что делать', async ({ page }) => {
  await mockCore(page);
  await page.route('**/api/tasks/t1/assign', () => undefined);
  await page.clock.install();
  await give(page);
  await expect(page.getByRole('button', { name: 'Отдать', exact: true })).toBeDisabled();
  await page.clock.runFor(31_000);
  await expect(alert(page)).toContainText('Сервер не ответил вовремя');
  await expect(page.getByRole('button', { name: 'Отдать', exact: true })).toBeEnabled();
});

test('сразу несколько: без ответа осталась одна, повторяется только она и с прежним ключом', async ({ page }) => {
  const m = await mockCore(page);
  const keys: (string | undefined)[] = [];
  await page.route('**/api/tasks/t4/assign', (r) => { keys.push(r.request().headers()['idempotency-key']); return keys.length === 1 ? r.fulfill(EMPTY) : r.fallback(); });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Все/ }).click();
  await page.getByLabel('Отметить №1403').check();
  await page.getByLabel('Отметить №1404').check();
  await page.getByLabel('Что сделать с отмеченными').selectOption('assign');
  await page.getByLabel('Кому').selectOption({ label: 'Хасанов Т. М.' });
  await page.getByRole('button', { name: 'Выполнить' }).click();
  await expect(alert(page)).toContainText('№1404');
  await expect(page.getByText('Отмечено 1')).toBeVisible();
  await page.getByRole('button', { name: 'Выполнить' }).click();
  await expect(page.getByText(/^Отмечено/)).toHaveCount(0);
  expect(keys[1]).toBe(keys[0]);
  expect(m.calls.filter((c) => c.path === '/tasks/t3/assign')).toHaveLength(1);
});

test('смена пароля и вход: пустой ответ шлюза не выглядит ни успехом, ни неверным паролем', async ({ page }) => {
  await mockCore(page);
  await page.route('**/api/auth/password', (r) => r.fulfill(EMPTY));
  await page.goto('/#/profile');
  await page.getByLabel('Текущий пароль').fill('старый-пароль');
  await page.getByLabel('Новый пароль, не короче 8 знаков').fill('новый-пароль');
  await page.getByLabel('Ещё раз').fill('новый-пароль');
  await page.getByRole('button', { name: 'Сменить пароль' }).click();
  await expect(alert(page)).toBeVisible();
  await expect(page.getByText('Пароль изменён')).toHaveCount(0);
  await page.addInitScript(() => localStorage.clear());
  await page.route('**/api/auth/login', (r) => r.fulfill(EMPTY));
  await page.reload();
  await page.getByLabel('Логин').fill('test');
  await page.getByLabel('Пароль').fill('пароль');
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByRole('alert')).toHaveText('Сервер не ответил. Попробуйте ещё раз.');
});
