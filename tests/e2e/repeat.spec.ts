import { expect, test, type Page } from '@playwright/test';
import { at, mockCalendar } from './mockCalendar';

const card = (page: Page) => page.getByLabel('Запись календаря');
const plans = (m: Awaited<ReturnType<typeof mockCalendar>>) => m.calls.filter((c) => c.path.endsWith('/duty/plan'));

async function open(page: Page, who: string, day: string) {
  await page.goto('/#/calendar');
  await page.getByRole('button', { name: `Добавить: ${who}, ${day}` }).click();
}

test('сутки через трое: видно дни до сохранения, больничный пропущен, лишний день снят, всё уходит одним запросом', async ({ page }) => {
  const m = await mockCalendar(page);
  await open(page, 'Хасанов Т. М.', '21 декабря');
  await card(page).getByLabel('День').fill('2026-12-17');
  await card(page).getByLabel('График').selectOption('day3');
  await card(page).getByRole('button', { name: 'Изменить' }).click();
  await expect(card(page).getByLabel('До', { exact: true })).toHaveValue('08:00');
  await expect(card(page).getByLabel('Ставить по')).toHaveValue('2027-01-16');
  // 17 декабря ещё на больничном; дальше 21, 25, 29 декабря и 2, 6, 10, 14 января.
  await expect(card(page).locator('.pd')).toHaveText(['17', '21', '25', '29', '2', '6', '10', '14']);
  await expect(card(page)).toContainText('7 смен, 168 ч.');
  await expect(card(page)).toContainText('Пропустим 1 день отсутствия');
  await card(page).getByRole('button', { name: 'суббота, 2 января' }).click();
  await page.screenshot({ path: 'test-results/shots/povtor-1366.png' });
  await card(page).getByRole('button', { name: 'Поставить 6 смен' }).click();
  await expect(page.getByRole('status')).toContainText('Поставлено: 6 смен');
  expect(plans(m)).toHaveLength(1);
  expect(plans(m)[0]).toMatchObject({ path: '/services/s1/duty/plan', body: { personId: 'p2' } });
  expect((plans(m)[0]!.body as { shifts: object[] }).shifts.slice(0, 2)).toEqual([{ startsAt: at('12-21T08:00'), endsAt: at('12-22T08:00') }, { startsAt: at('12-25T08:00'), endsAt: at('12-26T08:00') }]);
});

test('связь оборвалась: форма на месте, повтор не удваивает смены', async ({ page }) => {
  const m = await mockCalendar(page);
  let first = true;
  await page.route('**/api/services/*/duty/plan', async (route) => {
    if (!first) return route.fallback();
    first = false;
    // Ядро приняло, а ответ не дошёл.
    const b = route.request().postDataJSON();
    b.shifts.forEach((x: { startsAt: string; endsAt: string }, i: number) => m.shifts.push({ id: `n${i}`, serviceId: 's1', personId: b.personId, ...x }));
    return route.abort();
  });
  await open(page, 'Петров А. С.', '21 декабря');
  await card(page).getByLabel('График').selectOption('work');
  await card(page).getByRole('button', { name: 'Изменить' }).click();
  await card(page).getByLabel('Ставить по').fill('2026-12-27');
  await expect(card(page)).toContainText('Праздники программа не знает');
  await card(page).getByRole('button', { name: 'Поставить 5 смен' }).click();
  await expect(card(page).getByRole('alert')).toContainText('Нет связи');
  await card(page).getByRole('button', { name: 'Поставить 5 смен' }).click();
  await expect(page.getByRole('status')).toContainText('Поставлено: 5 смен');
  expect(m.shifts.filter((s) => s.personId === 'p1')).toHaveLength(7);
});

test('занятые дни пропускаются; дальше трёх месяцев не поставить', async ({ page }) => {
  await mockCalendar(page);
  await open(page, 'Петров А. С.', '17 декабря');
  await card(page).getByLabel('График').selectOption('two2');
  await card(page).getByRole('button', { name: 'Изменить' }).click();
  await card(page).getByLabel('До', { exact: true }).fill('08:00');
  await expect(card(page).locator('.pd.busy')).toHaveText(['18']);
  await expect(card(page)).toContainText('где смена уже стоит');
  await expect(card(page).getByLabel('Ставить по')).toHaveAttribute('max', '2027-03-16');
  await expect(card(page).getByRole('button', { name: 'пятница, 18 декабря' })).toHaveCount(0);
});

test('убрать все следующие: сначала сказано сколько, начатая смена остаётся', async ({ page }) => {
  const m = await mockCalendar(page);
  await page.goto('/#/calendar');
  await page.getByRole('button', { name: /Петров А. С., 16 декабря: смена/ }).click();
  await card(page).getByRole('button', { name: 'Убрать все следующие' }).click();
  await expect(card(page)).toContainText('Убрать 1 смену: 18 декабря');
  await card(page).getByRole('button', { name: 'Да, убрать' }).click();
  await expect(page.getByRole('status')).toContainText('Убрано: 1 смена');
  expect(m.shifts.map((s) => s.id)).toEqual(['d1', 'd3']);
  expect(m.calls.find((c) => c.path.endsWith('/plan/remove'))?.body).toEqual({ personId: 'p1', shiftIds: ['d2'] });
});
