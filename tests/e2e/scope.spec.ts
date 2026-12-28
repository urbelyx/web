import { expect, test, type Page } from '@playwright/test';
import { mockCore, TASKS, type Mock } from './mock';

// Мастер и начальник участка: права действуют только в своей службе (ЖЭУ № 1), чужих служб ядро им не показывает.
const MASTER = ['tasks.view', 'tasks.create', 'tasks.assign', 'tasks.complete', 'tasks.confirm', 'people.view', 'services.view', 'duty.manage'];
const CHIEF = [...MASTER.filter((x) => x !== 'tasks.complete'), 'tasks.resolve', 'tasks.cancel', 'people.manage', 'journal.view', 'accounts.view'];
const DIRECTOR = ['tasks.view', 'people.view', 'services.view'];
const person = (id: string, name: string, ...services: string[]) => ({ id, orgId: 'o', name, phone: null, roles: ['worker'], active: true, hasLogin: false,
  availability: 'available', specialties: [], memberships: services.map((serviceId) => ({ serviceId, position: 'worker' })), createdAt: '2026-12-01T00:00:00Z' });
const PEOPLE = [person('p1', 'Петров А. С.', 's1'), person('p2', 'Хасанов Т. М.', 's1', 's2'), person('p3', 'Галимов Р. Н.', 's1')];
const WORK = [{ id: 'w1', title: 'Нет горячей воды', serviceId: null, overHouse: false }, { id: 'w4', title: 'Нет света', serviceId: 's3', overHouse: true }];
const ALL = [{ id: 's0', title: 'Диспетчерская', isDefault: true }, { id: 's1', title: 'ЖЭУ № 1', isDefault: false }, { id: 's3', title: 'Аварийная', isDefault: false }];

async function enter(page: Page, role: string, grants: string[], scope: 'service' | 'org' = 'service', userId = 'u'): Promise<Mock> {
  const m = await mockCore(page);
  m.tasks = m.tasks.filter((t) => scope === 'org' || t.serviceId === 's1');
  const me = { userId, orgId: 'o', name: 'Проверка', roles: [role], grants: grants.map((permission) => ({ permission, scope, ...(scope === 'service' && { serviceIds: ['s1'] }) })),
    memberships: scope === 'org' ? [] : [{ serviceId: 's1', serviceName: 'ЖЭУ № 1', position: role }] };
  const reply = (path: string, items: unknown[]) => page.route(`**/api${path}`, (r) => (r.request().method() === 'GET' ? r.fulfill({ json: { items } }) : r.fallback()));
  await page.route('**/api/me', (r) => r.fulfill({ json: me }));
  await reply('/services', scope === 'org' ? ALL : [ALL[1]]);
  await reply('/people', PEOPLE);
  await reply('/work-types', WORK);
  await reply('/people/devices*', []);
  await reply('/people/specialties', []);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  return m;
}
const card = (page: Page) => page.getByLabel('Карточка заявки');

test('мастер: есть «Не назначены», нет кнопок, на которые ядро ответит отказом', async ({ page }) => {
  await enter(page, 'master', MASTER);
  await page.getByRole('tab', { name: /Не назначены/ }).click();
  await page.locator('tr[data-id="t1"]').click();
  await expect(card(page).getByRole('button', { name: 'Отдать исполнителю' })).toBeVisible();
  for (const name of ['Другая служба', 'Без выезда', 'Отменить']) await expect(card(page).getByRole('button', { name, exact: true })).toHaveCount(0);
  await page.getByLabel('Отметить №1401').check();
  await expect(page.getByLabel('Что сделать с отмеченными').locator('option')).toHaveText(['Что сделать…', 'Назначить']);
});

test('начальник: без выезда и отмена есть, передать некуда', async ({ page }) => {
  await enter(page, 'chief', CHIEF);
  await page.getByRole('tab', { name: /Не назначены/ }).click();
  await page.locator('tr[data-id="t1"]').click();
  await expect(card(page).getByRole('button', { name: 'Отменить', exact: true })).toBeVisible();
  await expect(card(page).getByRole('button', { name: 'Другая служба' })).toHaveCount(0);
  await card(page).getByRole('button', { name: 'Без выезда' }).click();
  await expect(card(page).getByText('сообщите диспетчеру: передаёт он')).toBeVisible();
});

test('начальник указывает вид работ: заявка остаётся в своей службе, чужая работа остановлена', async ({ page }) => {
  const m = await enter(page, 'chief', CHIEF);
  Object.assign(m.tasks.find((t) => t.id === 't1')!, { workTypeId: null, needsAttention: true, emergencyGroup: null, emergency: false, attentionReason: 'unknown_topic' });
  await page.reload();
  await page.getByRole('tab', { name: /Нужен человек/ }).click();
  await page.locator('tr[data-id="t1"]').click();
  await card(page).getByRole('button', { name: 'Нет света' }).click();
  await expect(card(page).getByText('Эту работу делает другая служба')).toBeVisible();
  await expect(card(page).getByRole('button', { name: 'Сохранить вид работ' })).toBeDisabled();
  await card(page).getByRole('button', { name: 'Нет горячей воды' }).click();
  await card(page).getByRole('button', { name: 'Сохранить вид работ' }).click();
  await expect.poll(() => m.calls.find((c) => c.path === '/tasks/t1/classify')?.body).toEqual({ workTypeId: 'w1', serviceId: 's1', expectedVersion: 1 });
});

test('новая заявка: дом другого ЖЭУ не отправляем, дом без ЖЭУ — в свою службу', async ({ page }) => {
  const m = await enter(page, 'chief', CHIEF);
  let house = { id: 'h1', addressText: 'ул. Учебная, 2', active: true };
  await page.route('**/api/houses?*', (r) => r.fulfill({ json: { items: [house] } }));
  await page.getByRole('button', { name: 'Новая заявка' }).click();
  const form = page.getByLabel('Новая заявка');
  await form.getByLabel('Адрес', { exact: true }).fill('учебная');
  await form.getByRole('button', { name: 'ул. Учебная, 2' }).click();
  await form.getByLabel('Что случилось').fill('Нет воды');
  await form.getByRole('button', { name: 'Нет горячей воды' }).click();
  await expect(form.getByText('Дом закреплён за другим ЖЭУ')).toBeVisible();
  await expect(form.getByRole('button', { name: 'Создать заявку' })).toBeDisabled();
  house = { id: 'h99', addressText: 'ул. Пробная, 9', active: true };
  await form.getByRole('button', { name: 'Другой адрес' }).click();
  await form.getByLabel('Адрес', { exact: true }).fill('пробная');
  await form.getByRole('button', { name: 'ул. Пробная, 9' }).click();
  await form.getByRole('button', { name: 'Создать заявку' }).click();
  await expect.poll(() => m.calls.find((c) => c.path === '/tasks' && c.method === 'POST')?.body).toMatchObject({ serviceId: 's1', workTypeId: 'w1' });
});

test('приёмка: отдельный список, дольше всех ждёт — сверху, свою работу принять нельзя', async ({ page }) => {
  const m = await enter(page, 'master', MASTER, 'service', 'p1');
  const done = (id: string, number: number, assigneeId: string, hours: number, level: string) => ({ ...TASKS[6]!, id, number, assigneeId, status: 'done', resultNote: 'Заменили кран',
    doneAt: new Date(Date.now() - hours * 3600_000).toISOString(), review: { level, responsible: [{ id: 'p9', name: 'Начальников Н. Н.' }] } });
  m.tasks[m.tasks.findIndex((x) => x.id === 't7')] = done('t7', 1407, 'p1', 2, 'waiting') as never;
  m.tasks.push(done('t50', 1450, 'p2', 30, 'reminded') as never, done('t51', 1451, 'p2', 80, 'digest') as never);
  await page.reload();
  const table = page.getByRole('table', { name: 'Работы, ожидающие приёмки' });
  await expect(table.locator('tbody tr b.wt')).toHaveCount(3);
  await expect.poll(() => table.locator('tbody tr').evaluateAll((x) => x.map((e) => e.getAttribute('data-id')))).toEqual(['t51', 't50', 't7']);
  await expect(table.locator('tr[data-id="t51"] .t-late')).toHaveText('3 дн');
  await expect(table.locator('tr[data-id="t51"]')).toContainText('Начальников Н. Н.');
  await expect(table.locator('tr[data-id="t50"] .t-soon')).toHaveText('30 ч');
  await table.locator('tr[data-id="t7"]').click();
  await expect(card(page).getByText('Это ваша работа')).toBeVisible();
  await expect(card(page).getByRole('button', { name: 'Подтвердить' })).toHaveCount(0);
  await table.locator('tr[data-id="t51"]').click();
  await expect(card(page).getByRole('button', { name: 'Подтвердить' })).toBeVisible();
});

test('сотрудники: начальник ведёт телефон и вход, роли и службы — нет', async ({ page }) => {
  const m = await enter(page, 'chief', CHIEF);
  await page.goto('/#/people');
  const person = page.getByLabel('Карточка сотрудника');
  await expect(page.getByRole('button', { name: 'Добавить сотрудника' })).toHaveCount(0);
  await page.getByRole('cell', { name: /Хасанов/ }).click();
  await expect(person.getByText('работает ещё и в другой службе')).toBeVisible();
  await expect(person.getByRole('button', { name: 'Сохранить' })).toHaveCount(0);
  await expect(person.getByRole('button', { name: /не на связи/ })).toHaveCount(0);
  await page.getByRole('cell', { name: /Петров/ }).click();
  await expect(person.getByText('Роли и службы меняет ответственный за сотрудников')).toBeVisible();
  await expect(person.getByRole('checkbox', { name: 'Администратор' })).toHaveCount(0);
  await expect(person.getByRole('button', { name: /Отключить/ })).toHaveCount(0);
  await page.route('**/api/people/p1', (r) => { m.calls.push({ method: 'PATCH', path: '/people/p1', body: r.request().postDataJSON(), key: undefined }); return r.fulfill({ json: PEOPLE[0] }); });
  await person.getByLabel('Рабочий телефон').fill('+7 900 000-00-11');
  await person.getByRole('button', { name: 'Сохранить' }).click();
  await expect.poll(() => m.calls.find((c) => c.path === '/people/p1')?.body).toEqual({ name: 'Петров А. С.', phone: '+7 900 000-00-11' });
});

test('ответственный за сотрудников: роль, служба и отключение только с основанием, себе нельзя', async ({ page }) => {
  const m = await enter(page, 'personnel', ['people.view', 'people.manage', 'people.appoint', 'standins.manage', 'services.view'], 'org', 'p3');
  await page.route('**/api/people/p*', (r) => { m.calls.push({ method: 'PATCH', path: '/people/p', body: r.request().postDataJSON(), key: undefined }); return r.fulfill({ json: PEOPLE[0] }); });
  await page.goto('/#/people');
  const person = page.getByLabel('Карточка сотрудника');
  await page.getByRole('cell', { name: /Петров/ }).click();
  await expect(person.getByRole('checkbox', { name: 'Администратор' })).toHaveCount(0);
  await person.getByRole('checkbox', { name: 'Мастер' }).check();
  await expect(person.getByRole('button', { name: 'Сохранить' })).toBeDisabled();
  await person.getByLabel('Основание').fill('Приказ 12');
  await person.getByRole('button', { name: 'Сохранить' }).click();
  await expect.poll(() => m.calls.find((c) => c.path === '/people/p')?.body).toMatchObject({ roles: ['worker', 'master'], reason: 'Приказ 12' });
  await person.getByRole('button', { name: 'Отключить…' }).click();
  await expect(person.getByRole('button', { name: 'Отключить', exact: true })).toBeDisabled();
  await person.getByLabel('Основание').last().fill('Приказ 13');
  await person.getByRole('button', { name: 'Отключить', exact: true }).click();
  await expect.poll(() => m.calls.filter((c) => c.path === '/people/p').at(-1)?.body).toEqual({ active: false, reason: 'Приказ 13' });
  await page.getByRole('cell', { name: /Галимов/ }).click();
  await expect(person.getByText('Свои роли и службы менять нельзя')).toBeVisible();
  await expect(person.getByRole('button', { name: /Отключить/ })).toHaveCount(0);
});

test('мастер отмечает «не на связи» и передаёт заявки, но карточку не правит', async ({ page }) => {
  await enter(page, 'master', MASTER);
  await page.goto('/#/people');
  await page.getByRole('cell', { name: /Петров/ }).click();
  const person = page.getByLabel('Карточка сотрудника');
  await expect(person.getByRole('button', { name: /не на связи/ })).toBeVisible();
  await expect(person.getByLabel('Кому передать заявки')).toBeVisible();
  await expect(person.getByRole('button', { name: 'Сохранить' })).toHaveCount(0);
  await expect(person.getByText('Специальности')).toHaveCount(0);
});

test('директор сотрудников только видит', async ({ page }) => {
  await enter(page, 'director', DIRECTOR, 'org');
  await page.goto('/#/people');
  await page.getByRole('cell', { name: /Петров/ }).click();
  const person = page.getByLabel('Карточка сотрудника');
  await expect(person.getByRole('button', { name: 'Сохранить' })).toHaveCount(0);
  await expect(person.getByRole('button', { name: /не на связи/ })).toHaveCount(0);
  await expect(person.getByLabel('Кому передать заявки')).toHaveCount(0);
});
