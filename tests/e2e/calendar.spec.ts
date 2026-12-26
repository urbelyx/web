import { expect, test, type Page } from '@playwright/test';
import { TASKS } from './mock';
import { at, mockCalendar } from './mockCalendar';

const row = (page: Page, name: string) => page.getByRole('row', { name, exact: true });
const hours = (page: Page, name: string) => row(page, name).locator('.ch');
const card = (page: Page) => page.getByLabel('Запись календаря');
const sick = (page: Page) => row(page, 'Хасанов Т. М.').getByRole('button', { name: /Больничный по/ });

test('месяц: часы по графику, ночная смена делится по дням, больничный полосой', async ({ page }) => {
  await mockCalendar(page);
  await page.goto('/#/calendar');
  await expect(page.getByRole('heading', { name: 'Декабрь 2026' })).toBeVisible();
  await expect(hours(page, 'Петров А. С.')).toContainText('24 ч');
  await expect(row(page, 'Петров А. С.').locator('.cs')).toHaveText(['12', '4', '8']);
  await expect(hours(page, 'Хасанов Т. М.')).toContainText('отсутствие 5 дн.');
  await expect(sick(page)).toHaveAccessibleName('Хасанов Т. М.: Больничный по 18 декабря');
  await page.screenshot({ path: 'test-results/shots/kalendar-1366.png' });
  await page.getByRole('button', { name: 'Неделя' }).click();
  await expect(page.getByRole('heading', { name: '14–20 декабря 2026' })).toBeVisible();
  await expect(row(page, 'Петров А. С.').locator('.cs').first()).toContainText('08:00–20:00');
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
  await card(page).getByRole('button', { name: 'Отметить', exact: true }).click();
  await expect(card(page)).toHaveCount(0);
  expect(m.calls.find((c) => c.method === 'POST' && c.path === '/absences')?.body).toEqual({ personId: 'p1', kind: 'sick', startsAt: at('12-18T00:00'), endsAt: at('12-21T00:00') });
  await expect(row(page, 'Петров А. С.').locator('.cs.lost')).toHaveText(['!', '!']);
  await expect(hours(page, 'Петров А. С.')).toContainText('12 ч');
  await row(page, 'Петров А. С.').getByRole('button', { name: /Больничный/ }).click();
  await expect(card(page)).toContainText('Поставьте замену');
  await card(page).getByRole('button', { name: 'Убрать отметку' }).click();
  await card(page).getByRole('button', { name: 'Да, убрать' }).click();
  await expect(hours(page, 'Петров А. С.')).toContainText('24 ч');
});

test('смена из клетки через полночь; второй раз отсутствие не заводим, а продлеваем', async ({ page }) => {
  const m = await mockCalendar(page);
  await page.goto('/#/calendar');
  await page.getByRole('button', { name: 'Добавить: Иванова Е. П., 22 декабря' }).click();
  await card(page).getByLabel('С', { exact: true }).fill('20:00');
  await card(page).getByLabel('До', { exact: true }).fill('08:00');
  await expect(card(page)).toContainText('Смена закончится на следующий день');
  await card(page).getByRole('button', { name: 'Поставить смену' }).click();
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

test('без права менять график: всё видно, кнопок нет', async ({ page }) => {
  await mockCalendar(page, ['self.view', 'tasks.view', 'people.view', 'services.view']);
  await page.goto('/#/calendar');
  await sick(page).click();
  await expect(card(page)).toContainText('Больничный');
  await expect(card(page).getByRole('button')).toHaveText(['Закрыть']);
  await card(page).getByRole('button', { name: 'Закрыть' }).click();
  await expect(page.getByRole('button', { name: /^Добавить/ })).toHaveCount(0);
});
