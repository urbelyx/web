import { expect, test, type Page } from '@playwright/test';
import { TASKS } from './mock';
import { ALL, at, mockCalendar } from './mockCalendar';

const row = (page: Page, name: string) => page.getByRole('row', { name, exact: true });
const hours = (page: Page, name: string) => row(page, name).locator('.ch');
const card = (page: Page) => page.getByLabel('Запись календаря');
const sick = (page: Page) => row(page, 'Хасанов Т. М.').getByRole('button', { name: /Больничный по/ });

test('месяц: часы по графику, одна смена — одна отметка, больничный полосой', async ({ page }) => {
  await mockCalendar(page);
  await page.goto('/#/calendar');
  await expect(page.getByRole('heading', { name: 'Декабрь 2026' })).toBeVisible();
  await expect(hours(page, 'Петров А. С.')).toContainText('24 ч');
  await expect(row(page, 'Петров А. С.').locator('.cs')).toHaveText([/^День/, /^Ночь/]);
  await expect(row(page, 'Петров А. С.').getByRole('button', { name: /18 декабря: смена ночь, 20:00–08:00/ })).toBeVisible();
  await expect(hours(page, 'Хасанов Т. М.')).toContainText('отсутствие 5 дн.');
  await expect(sick(page)).toHaveAccessibleName('Хасанов Т. М.: Больничный по 18 декабря');
  await page.screenshot({ path: 'test-results/shots/kalendar-1366.png' });
  await page.getByRole('button', { name: 'Неделя' }).click();
  await expect(page.getByRole('heading', { name: '14–20 декабря 2026' })).toBeVisible();
  await expect(row(page, 'Петров А. С.').locator('.cs')).toHaveText(['День08:00–20:00ЖЭУ № 1', 'Ночь20:00–08:00ЖЭУ № 1', 'до 08:00ЖЭУ № 1']);
  await page.getByRole('button', { name: 'Позже' }).click();
  await expect(page.getByRole('heading', { name: '21–27 декабря 2026' })).toBeVisible();
  await expect(hours(page, 'Петров А. С.')).toContainText('нет смен');
});

test('продлить больничный: та же запись, потом сразу раздача заявок', async ({ page }) => {
  const m = await mockCalendar(page);
  m.held = TASKS.filter((t) => t.id === 't5');
  await page.goto('/#/calendar');
  await sick(page).click();
  await expect(card(page).getByRole('button', { name: 'Продлить' })).toBeDisabled();
  await card(page).getByLabel('Отсутствует по').fill('2026-12-25');
  await card(page).getByRole('button', { name: 'Продлить по 25 декабря' }).click();
  await expect(page.getByLabel('Заявки отсутствующего', { exact: true })).toContainText('№1405');
  expect(m.calls.filter((c) => c.method === 'PATCH')).toEqual([{ method: 'PATCH', path: '/absences/a1', body: { endsAt: at('12-26T00:00'), expectedEndsAt: at('12-19T00:00') } }]);
  expect(m.away).toHaveLength(1);
  await expect(hours(page, 'Хасанов Т. М.')).toContainText('отсутствие 12 дн.');
});

test('связь оборвалась после продления: повтор проходит, запись одна', async ({ page }) => {
  const m = await mockCalendar(page);
  let first = true;
  await page.route('**/api/absences/a1', async (route) => {
    if (route.request().method() !== 'PATCH' || !first) return route.fallback();
    first = false;
    m.away[0]!.endsAt = route.request().postDataJSON().endsAt;
    return route.abort();
  });
  await page.goto('/#/calendar');
  await sick(page).click();
  await card(page).getByLabel('Отсутствует по').fill('2026-12-25');
  await card(page).getByRole('button', { name: 'Продлить по 25 декабря' }).click();
  await expect(card(page).getByRole('alert')).toContainText('Нет связи');
  await card(page).getByRole('button', { name: 'Продлить по 25 декабря' }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('Открытых заявок за сотрудником нет');
  expect(m.away).toHaveLength(1);
});

test('срок уже изменил другой: сказано об этом, показан новый срок, чужое не затёрто', async ({ page }) => {
  const m = await mockCalendar(page);
  await page.goto('/#/calendar');
  await sick(page).click();
  m.away[0]!.endsAt = at('12-23T00:00');
  await card(page).getByLabel('Отсутствует по').fill('2026-12-25');
  await card(page).getByRole('button', { name: 'Продлить по 25 декабря' }).click();
  await expect(page.getByRole('status')).toContainText('изменил другой сотрудник');
  await expect(card(page).getByLabel('Отсутствует по')).toHaveValue('2026-12-22');
  expect(m.away[0]!.endsAt).toBe(at('12-23T00:00'));
  await card(page).getByLabel('Отсутствует по').fill('2026-12-25');
  await card(page).getByRole('button', { name: 'Продлить по 25 декабря' }).click();
  await expect(card(page)).toHaveCount(0);
  expect(m.away[0]!.endsAt).toBe(at('12-26T00:00'));
});

test('больничный на день смены: смена подсвечена, часы вычтены, отметку можно убрать', async ({ page }) => {
  const m = await mockCalendar(page);
  await page.goto('/#/calendar');
  await row(page, 'Петров А. С.').getByRole('button', { name: /18 декабря: смена/ }).click();
  await card(page).getByRole('button', { name: 'Отметить отсутствие' }).click();
  await expect(card(page).getByLabel('Причина')).toHaveValue('sick');
  await card(page).getByLabel('По (включительно)').fill('2026-12-20');
  await card(page).getByRole('button', { name: 'Отметить 18 декабря — 20 декабря' }).click();
  await expect(card(page)).toHaveCount(0);
  expect(m.calls.find((c) => c.method === 'POST' && c.path === '/absences')?.body).toEqual({ personId: 'p1', kind: 'sick', startsAt: at('12-18T00:00'), endsAt: at('12-21T00:00') });
  await expect(row(page, 'Петров А. С.').locator('.cs.lost')).toHaveCount(1);
  await expect(row(page, 'Петров А. С.').getByRole('button', { name: 'Нужна замена: 18' })).toBeVisible();
  await expect(hours(page, 'Петров А. С.')).toContainText('12 ч');
  await row(page, 'Петров А. С.').getByRole('button', { name: /Больничный/ }).click();
  await expect(card(page)).toContainText('Поставьте их другим');
  await card(page).getByRole('button', { name: 'Убрать отметку' }).click();
  await card(page).getByRole('button', { name: 'Да, убрать' }).click();
  await expect(hours(page, 'Петров А. С.')).toContainText('24 ч');
});

test('смена из клетки через полночь; второй раз отсутствие не заводим, а продлеваем', async ({ page }) => {
  const m = await mockCalendar(page);
  await page.goto('/#/calendar');
  await page.getByRole('button', { name: 'Добавить: Иванова Е. П., 22 декабря' }).click();
  await expect(card(page)).toContainText('С 08:00 до 20:00');
  await card(page).getByRole('button', { name: 'Изменить' }).click();
  await card(page).getByLabel('С', { exact: true }).fill('20:00');
  await card(page).getByLabel('До', { exact: true }).fill('08:00');
  await expect(card(page)).toContainText('Смена закончится на следующий день');
  await card(page).getByRole('button', { name: 'Поставить смену 22 декабря' }).click();
  await expect(hours(page, 'Иванова Е. П.')).toContainText('24 ч');
  expect(m.calls.find((c) => c.method === 'POST')).toEqual({ method: 'POST', path: '/services/s0/duty', body: { personId: 'p9', startsAt: at('12-22T20:00'), endsAt: at('12-23T08:00') } });
  await page.getByRole('button', { name: 'Добавить', exact: true }).click();
  await card(page).getByRole('tab', { name: 'Отсутствие' }).click();
  await card(page).getByLabel('Кто').selectOption({ label: 'Хасанов Т. М.' });
  await expect(card(page)).toContainText('Уже отмечено: больничный');
  await card(page).getByRole('button', { name: 'Открыть и продлить' }).click();
  await expect(card(page).getByLabel('Отсутствует по')).toHaveValue('2026-12-18');
});

test('смену можно убрать; отбор по службе и дни без дежурного диспетчера', async ({ page }) => {
  const m = await mockCalendar(page);
  await page.goto('/#/calendar');
  await row(page, 'Петров А. С.').getByRole('button', { name: /16 декабря: смена/ }).click();
  await card(page).getByRole('button', { name: 'Убрать смену' }).click();
  await card(page).getByRole('button', { name: 'Да, убрать' }).click();
  await expect(hours(page, 'Петров А. С.')).toContainText('12 ч');
  expect(m.calls.some((c) => c.method === 'DELETE' && c.path === '/services/s1/duty/d1')).toBe(true);
  await page.getByLabel('Служба').selectOption({ label: 'Диспетчерская' });
  await expect(row(page, 'Петров А. С.')).toHaveCount(0);
  await expect(page.getByText('Дежурного диспетчера в эти дни нет')).toBeVisible();
});

test('сначала открыта своя служба; вчерашние сутки видны сегодня, пока идут', async ({ page }) => {
  const m = await mockCalendar(page);
  m.shifts.push({ id: 'd9', serviceId: 's1', personId: 'p1', startsAt: at('12-15T20:00'), endsAt: at('12-16T20:00') });
  await page.route('**/api/me', (route) => route.fulfill({ json: { userId: 'u', orgId: 'o', name: 'Начальник', roles: ['chief'], memberships: [{ serviceId: 's1', serviceName: 'ЖЭУ № 1', position: 'chief' }], grants: ALL.map((permission) => ({ permission, scope: 'service', serviceIds: ['s1'] })) } }));
  await page.goto('/#/calendar');
  await expect(row(page, 'Петров А. С.')).toBeVisible();
  await expect(page.getByLabel('Служба')).toHaveValue('s1');
  await expect(row(page, 'Иванова Е. П.')).toHaveCount(0);
  await expect(row(page, 'Петров А. С.').locator('.cs.tail')).toHaveText('до 20');
  await page.getByLabel('Служба').selectOption('');
  await expect(row(page, 'Иванова Е. П.')).toBeVisible();
});

test('кадровик: права на заявки нет, а график и больничные всех служб ведёт', async ({ page }) => {
  const m = await mockCalendar(page, ['self.view', 'people.view', 'services.view', 'duty.manage']);
  await page.goto('/#/calendar');
  await expect(row(page, 'Иванова Е. П.')).toBeVisible();
  await expect(page.getByLabel('Служба')).toHaveValue('');
  await sick(page).click();
  await expect(card(page).getByRole('button', { name: 'Раздать заявки' })).toHaveCount(0);
  await card(page).getByLabel('Отсутствует по').fill('2026-12-25');
  await card(page).getByRole('button', { name: 'Продлить по 25 декабря' }).click();
  await expect(page.getByRole('status')).toContainText('Отсутствие отмечено');
  expect(m.calls.some((c) => c.path.startsWith('/tasks'))).toBe(false);
});

test('без права менять график: видно, что человека нет и до какого дня, а причины и кнопок нет', async ({ page }) => {
  await mockCalendar(page, ['self.view', 'tasks.view', 'people.view', 'services.view']);
  await page.goto('/#/calendar');
  await page.getByRole('button', { name: 'Хасанов Т. М.: Отсутствует по 18 декабря' }).click();
  await expect(card(page)).toContainText('Отсутствует');
  await expect(page.getByText('Больничный')).toHaveCount(0);
  await expect(card(page).getByRole('button')).toHaveText(['Закрыть']);
  await card(page).getByRole('button', { name: 'Закрыть' }).click();
  await expect(page.getByRole('button', { name: /^Добавить/ })).toHaveCount(0);
});

test('сотрудника отключили, а смены стоят: нужна замена, в часы они не идут, убрать можно', async ({ page }) => {
  const m = await mockCalendar(page);
  await page.route('**/api/people', (route) => route.fulfill({ json: { items: [{ id: 'p1', orgId: 'o', name: 'Петров А. С.', phone: null, roles: ['worker'], active: false, hasLogin: true, memberships: [{ serviceId: 's1', position: 'worker' }], createdAt: at('12-01T00:00') }] } }));
  await page.goto('/#/calendar');
  await expect(row(page, 'Петров А. С.').locator('.cn')).toContainText('отключён');
  // Смена 16 декабря идёт с 08:00, сейчас полдень: до отключения четыре часа.
  await expect(hours(page, 'Петров А. С.')).toContainText('4 ч');
  await row(page, 'Петров А. С.').getByRole('button', { name: /18 декабря: смена ночь.*нужна замена/ }).click();
  await expect(card(page)).toContainText('Нужна замена: сотрудник отключён');
  await card(page).getByRole('button', { name: 'Убрать смену' }).click();
  await card(page).getByRole('button', { name: 'Да, убрать' }).click();
  await expect(page.getByRole('status')).toContainText('Смена убрана');
  expect(m.shifts.map((s) => s.id)).not.toContain('d2');
});
