import { expect, test } from '@playwright/test';
import { mockAdmin } from './mockAdmin';

const ALL = ['self.view', 'tasks.view', 'people.view', 'people.manage', 'people.appoint', 'services.view', 'duty.manage', 'settings.manage'];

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
  await expect.poll(() => m.calls.find((c) => c.method === 'POST' && c.path === '/people')?.body)
    .toEqual({ name: 'Новикова О. П.', roles: ['worker'], memberships: [{ serviceId: 's1', position: 'worker' }] });
  await expect(page.getByLabel('Фамилия, имя, отчество')).toHaveValue('Новикова О. П.');
  await page.getByLabel(/Логин/).fill('novikova.o');
  await page.getByRole('button', { name: 'Выдать вход' }).click();
  await expect(page.getByText('Передайте сотруднику')).toBeVisible();
  await expect.poll(() => m.calls.some((c) => c.method === 'PUT')).toBe(true);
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
  await expect.poll(() => m.calls.some((c) => c.method === 'POST')).toBe(true);
  const b = m.calls.find((c) => c.method === 'POST')?.body as { startsAt: string; endsAt: string };
  expect(Date.parse(b.endsAt) - Date.parse(b.startsAt)).toBe(12 * 3600_000);
  await page.screenshot({ path: 'test-results/shots/dezhurstva-1366.png' });
});

test('дежурства: смену диспетчера можно поставить', async ({ page }) => {
  const m = await mockAdmin(page, ALL);
  await page.goto('/#/duty');
  await expect(page.getByLabel('Служба').locator('option')).toHaveText(['ЖЭУ № 1', 'Аварийная', 'Диспетчерская', 'Все службы и отсутствия']);
  await expect(page.getByLabel('Служба')).toHaveValue('s1');
  await page.getByLabel('Служба').selectOption({ label: 'Диспетчерская' });
  await expect(page.getByText('Дежурного диспетчера в этот день нет.').first()).toBeVisible();
  await expect(page.getByLabel('Кто').locator('option')).toHaveText(['Иванова Е. П.']);
  await page.getByRole('button', { name: 'Добавить', exact: true }).click();
  await expect.poll(() => m.calls.find((c) => c.method === 'POST')?.path).toBe('/services/s0/duty');
  await expect(page.locator('.shift')).toContainText(['Иванова Е. П.']);
  await page.getByLabel('Служба').selectOption({ label: 'Все службы и отсутствия' });
  await expect(page.locator('table.cal tr', { hasText: 'Иванова Е. П.' }).locator('.sh').first()).toContainText('Диспетчерская');
});

test('службы и сроки: срок вида работ в часах уходит в минутах', async ({ page }) => {
  const m = await mockAdmin(page, ALL);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/services');
  await page.getByLabel('Срок, часов').fill('24');
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect.poll(() => m.calls.find((c) => c.method === 'PATCH' && c.path === '/work-types/w1')?.body).toEqual({ dueMinutes: 1440, serviceId: null, overHouse: false });
  await expect(page.getByRole('button', { name: 'Сохранить' })).toHaveCount(0);
  await page.getByLabel('Служба', { exact: true }).last().selectOption({ label: 'Аварийная' });
  await expect(page.getByText('В эту службу, только если дом не закреплён за ЖЭУ.')).toBeVisible();
  await page.getByLabel('Важнее участка дома').check();
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect.poll(() => m.calls.filter((c) => c.method === 'PATCH' && c.path === '/work-types/w1').at(-1)?.body).toEqual({ dueMinutes: 1440, serviceId: 's2', overHouse: true });
  await page.screenshot({ path: 'test-results/shots/sluzhby-1366.png' });
});

test('дома и участки: участок дома меняется, остальные остаются', async ({ page }) => {
  const m = await mockAdmin(page, ALL);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/houses');
  await page.getByLabel('Участок').nth(1).selectOption({ label: 'Аварийная' });
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect.poll(() => m.calls.some((c) => c.method === 'PUT')).toBe(true);
  const put = m.calls.find((c) => c.method === 'PUT' && c.path === '/houses/services')?.body as { items: unknown[] };
  expect(put.items).toEqual([{ houseId: 'h1', serviceId: 's1' }, { houseId: 'h9', serviceId: 's1' }, { houseId: 'h2', serviceId: 's2' }]);
});

test('профиль: смена своего пароля, ошибка текущего пароля понятна', async ({ page }) => {
  await mockAdmin(page, ALL);
  await page.goto('/');
  await page.getByRole('link', { name: /Профиль: Проверка Админ/ }).click();
  await page.getByLabel('Текущий пароль').fill('не-тот');
  await page.getByLabel(/Новый пароль/).fill('новый-пароль-1');
  await page.getByLabel('Ещё раз').fill('новый-пароль-1');
  await page.getByRole('button', { name: 'Сменить пароль' }).click();
  await expect(page.getByRole('alert')).toContainText('Текущий пароль указан неверно');
  await page.getByLabel('Текущий пароль').fill('старый-пароль');
  await page.getByRole('button', { name: 'Сменить пароль' }).click();
  await expect(page.getByRole('status')).toContainText('Пароль изменён');
});

test('справка бота: без ответа согласовать нельзя, с ответом — можно', async ({ page }) => {
  const m = await mockAdmin(page, ALL);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/reference');
  await page.getByText('Как передать показания').click();
  await expect(page.locator('option[value="agreed"]')).toHaveAttribute('disabled', '');
  await page.getByLabel('Ответ жителю').fill('Показания принимаются с 20 по 25 число.');
  await page.getByLabel('Оставить заявку').check();
  await page.getByLabel('Состояние').selectOption('agreed');
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect.poll(() => m.calls.find((c) => c.method === 'PUT')?.body).toEqual({ title: 'Как передать показания', hint: null,
    answer: 'Показания принимаются с 20 по 25 число.', buttons: ['new_request'], status: 'agreed' });
});

test('службы и сроки: добавить службу и вид работ кнопкой', async ({ page }) => {
  const m = await mockAdmin(page, ALL);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/services');
  await page.getByRole('button', { name: 'Добавить службу' }).click();
  await page.getByLabel('Название новой службы').fill('ЖЭУ № 4');
  await page.getByRole('button', { name: 'Добавить', exact: true }).click();
  await expect.poll(() => m.calls.find((c) => c.method === 'POST' && c.path === '/services')?.body).toEqual({ title: 'ЖЭУ № 4', deliveryMode: 'manual', phone: null });
  await expect(page.getByRole('cell', { name: 'ЖЭУ № 4' })).toBeVisible();
  await page.getByRole('button', { name: 'Добавить вид работ' }).click();
  await page.getByLabel('Название вида работ').fill('Нет отопления');
  await page.getByLabel('Срок нового вида работ, часов').fill('24');
  await page.getByLabel('Служба нового вида работ').selectOption({ label: 'ЖЭУ № 4' });
  await page.getByRole('button', { name: 'Добавить', exact: true }).click();
  await expect.poll(() => m.calls.find((c) => c.method === 'POST' && c.path === '/work-types')?.body).toMatchObject({ title: 'Нет отопления', dueMinutes: 1440, serviceId: 's3' });
  const code = (m.calls.find((c) => c.method === 'POST' && c.path === '/work-types')!.body as { code: string }).code;
  expect(code).toMatch(/^[a-z0-9_]{1,50}$/);
  await expect(page.getByRole('cell', { name: 'Нет отопления' })).toBeVisible();
});

test('дежурства: все службы и отсутствия на одной неделе', async ({ page }) => {
  await mockAdmin(page, ALL);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/duty');
  await page.getByLabel('Служба').selectOption({ label: 'Все службы и отсутствия' });
  const row = page.locator('table.cal tr', { hasText: 'Петров А. С.' });
  await expect(row.locator('td.today .sh')).toContainText('ЖЭУ № 1');
  await expect(page.getByRole('button', { name: 'Убрать' })).toHaveCount(0);
});

test('сотрудники: вход закрыт после ошибок — открыть сейчас', async ({ page }) => {
  const m = await mockAdmin(page, ALL);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/people');
  await expect(page.getByRole('row', { name: /Петров А\. С\..*вход закрыт/ })).toBeVisible();
  await page.getByRole('row', { name: /Петров А\. С\./ }).click();
  await expect(page.getByText(/Вход закрыт до \d\d:\d\d/)).toBeVisible();
  await page.getByRole('button', { name: 'Открыть вход' }).click();
  await expect.poll(() => m.calls.some((c) => c.method === 'DELETE' && c.path === '/people/p1/lock')).toBe(true);
  await expect(page.getByText(/Вход закрыт до/)).toBeHidden();
});
