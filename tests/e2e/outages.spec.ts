import { expect, test, type Page } from '@playwright/test';
import { mockOutages, type OutageMock } from './mockOutages';

const sent = (m: OutageMock, path: string, method = 'POST') => m.calls.filter((c) => c.method === method && c.path === path).map((c) => c.body);
const open = async (page: Page, width = 1700) => { await page.setViewportSize({ width, height: 960 }); await page.goto('/#/outages'); };
const card = (page: Page) => page.getByRole('complementary', { name: 'Карточка отключения' });

test('список, карточка, история; срок прошёл — видно, но отключение действует', async ({ page }) => {
  await mockOutages(page);
  await open(page);
  await expect(page.getByRole('row', { name: /Отопление.*Срок прошёл/ })).toBeVisible();
  await page.getByRole('button', { name: 'Холодная вода' }).click();
  await expect(card(page)).toContainText('подъезд 3');
  await expect(card(page)).toContainText('Нет детали');
  await expect(card(page)).toContainText('причина: Авария → Порыв на вводе');
  await page.screenshot({ path: 'test-results/shots/otklyucheniya-1700.png' });
  for (const w of [1366, 1100]) { await page.setViewportSize({ width: w, height: 768 }); await page.screenshot({ path: `test-results/shots/otklyucheniya-${w}.png` }); }
});

test('обращения: одно на ремонт, остальные подтверждены вместе', async ({ page }) => {
  const m = await mockOutages(page);
  await open(page);
  await page.getByRole('button', { name: 'Холодная вода' }).click();
  await card(page).getByRole('button', { name: 'На ремонт' }).first().click();
  await expect(page.getByRole('status')).toContainText('№1501 отправлена на ремонт');
  await card(page).getByRole('button', { name: 'Подтвердить связь: 2' }).click();
  await expect.poll(() => sent(m, '/outages/o1/tasks')).toEqual([{ taskIds: ['t2', 't3'] }]);
  await expect(card(page)).toContainText('Подтверждено: 4 обращения');
});

const UNSURE = { code: 'reason_needed', message: 'Из обращения не понять, какого ресурса нет. Подтвердите отдельно и укажите причину' };

test('обращения: неподходящие пропущены с пояснением, неоднозначное — по одному с причиной', async ({ page }) => {
  const m = await mockOutages(page);
  m.refuse = { t1: { code: 'own_fault', message: 'Похоже на отдельную неисправность. Направьте на ремонт' }, t2: UNSURE };
  await open(page);
  await page.getByRole('button', { name: 'Холодная вода' }).click();
  await card(page).getByRole('button', { name: 'Подтвердить связь: 3' }).click();
  await expect(page.getByRole('status')).toContainText('Связано с отключением: 1 обращение');
  await expect(card(page)).toContainText('Не связано: 2 обращения');
  await expect(card(page)).toContainText('Похоже на отдельную неисправность');
  await expect(card(page).getByRole('button', { name: 'Подтвердить связь: 0' })).toBeDisabled();
  await expect(card(page).getByRole('button', { name: 'Связать с причиной' })).toHaveCount(1);
  await expect(card(page).getByRole('button', { name: 'Связать с причиной' })).toBeDisabled();
  await card(page).getByRole('textbox', { name: 'Причина связи №1502' }).fill('Перезвонили, нет холодной воды');
  for (const w of [1700, 1100]) { await page.setViewportSize({ width: w, height: 900 }); await card(page).getByRole('button', { name: 'Связать с причиной' }).scrollIntoViewIfNeeded(); await page.screenshot({ path: `test-results/shots/otklyucheniya-skip-${w}.png` }); }
  await card(page).getByRole('button', { name: 'Связать с причиной' }).click();
  await expect(card(page)).toContainText('Не связано: 1 обращение');
  expect(sent(m, '/outages/o1/tasks')).toEqual([{ taskIds: ['t1', 't2', 't3'] }, { taskIds: ['t2'], note: 'Перезвонили, нет холодной воды', expectedVersion: 1 }]);
});

test('обращения: житель дописал, пока писали причину, — сначала прочитать, потом решать заново', async ({ page }) => {
  const m = await mockOutages(page);
  m.refuse = { t2: UNSURE };
  await open(page);
  await page.getByRole('button', { name: 'Холодная вода' }).click();
  await card(page).getByRole('button', { name: 'Подтвердить связь: 3' }).click();
  await card(page).getByRole('textbox', { name: 'Причина связи №1502' }).fill('Нет воды');
  m.wrote('t2');
  await card(page).getByRole('button', { name: 'Связать с причиной' }).click();
  await expect(card(page)).toContainText('Заявка изменилась, пока вы решали');
  await expect(card(page).getByRole('link', { name: 'житель написал' })).toHaveAttribute('href', '#/tasks/t2');
  await expect(card(page).getByRole('button', { name: 'Связать с причиной' })).toHaveCount(0);
  for (const w of [1700, 1100]) { await page.setViewportSize({ width: w, height: 900 }); await page.screenshot({ path: `test-results/shots/otklyucheniya-dopisal-${w}.png` }); }
  await card(page).getByRole('checkbox', { name: /1502/ }).check();
  await card(page).getByRole('button', { name: 'Подтвердить связь: 1' }).click();
  await card(page).getByRole('textbox', { name: 'Причина связи №1502' }).fill('Прочитали: речь о воде');
  await card(page).getByRole('button', { name: 'Связать с причиной' }).click();
  await expect(page.getByRole('status')).toContainText('Связано с отключением: 1 обращение');
  expect(sent(m, '/outages/o1/tasks').at(-1)).toEqual({ taskIds: ['t2'], note: 'Прочитали: речь о воде', expectedVersion: 2 });
});

test('новое отключение: повтор предлагает дополнить имеющееся', async ({ page }) => {
  const m = await mockOutages(page);
  await open(page);
  await page.getByRole('button', { name: 'Новое отключение' }).click();
  await page.getByLabel('Что отключено').selectOption({ label: 'Холодная вода' });
  await page.getByLabel('Причина').fill('Порыв');
  const houses = page.getByRole('textbox', { name: 'Дома' });
  await houses.fill('Учебная'); await page.getByRole('button', { name: 'ул. Учебная, 1' }).click();
  await houses.fill('Учебная'); await page.getByRole('button', { name: 'ул. Учебная, 4' }).click();
  await page.getByRole('group', { name: 'ул. Учебная, 4' }).getByRole('textbox', { name: 'Подъезды' }).fill('1, 2');
  await page.screenshot({ path: 'test-results/shots/otklyucheniya-new.png' });
  await page.getByRole('button', { name: 'Зарегистрировать' }).click();
  await expect(page.getByText('Вторую запись делать не нужно')).toBeVisible();
  expect(sent(m, '/outages')[0]).toMatchObject({ resource: 'cold_water', kind: 'emergency', plannedEndAt: null, places: [{ houseId: 'h1' }, { houseId: 'h4', entrances: ['1', '2'] }] });
  await page.getByRole('button', { name: /Холодная вода, ул\. Учебная, 1/ }).click();
  await page.getByRole('group', { name: 'ул. Учебная, 1' }).getByRole('button', { name: 'Убрать' }).click();
  await page.getByRole('button', { name: 'Добавить', exact: true }).click();
  await expect.poll(() => sent(m, '/outages/o1/places')).toEqual([{ places: [{ houseId: 'h4', entrances: ['1', '2'] }], expectedVersion: 2 }]);
  await expect(card(page)).toContainText('ждёт подтверждения');
});

test('восстановление: сначала один дом, потом всё', async ({ page }) => {
  const m = await mockOutages(page);
  await open(page);
  await page.getByRole('button', { name: 'Холодная вода' }).click();
  await card(page).getByRole('button', { name: 'Восстановлено' }).click();
  await page.getByLabel('ул. Учебная, 2, подъезд 3').uncheck();
  await page.screenshot({ path: 'test-results/shots/otklyucheniya-restore.png' });
  await card(page).getByRole('button', { name: 'Отметить' }).click();
  await expect(page.getByRole('status')).toContainText('Восстановление отмечено');
  expect(sent(m, '/outages/o1/restore')[0]).toMatchObject({ places: [{ houseId: 'h1' }], expectedVersion: 2 });
  await card(page).getByRole('button', { name: 'Восстановлено' }).click();
  await card(page).getByRole('button', { name: 'Восстановлено везде' }).click();
  await expect(page.getByRole('status')).toContainText('отключение завершено');
  expect(sent(m, '/outages/o1/restore')[1]).not.toHaveProperty('places');
});

test('чужая правка: действие не проходит молча, карточка обновляется', async ({ page }) => {
  const m = await mockOutages(page);
  await open(page);
  await page.getByRole('button', { name: 'Отопление' }).click();
  m.outages[1]!.version = 7;
  await card(page).getByRole('button', { name: 'Сроки' }).click();
  await page.getByLabel('Причина').fill('Другая причина');
  await card(page).getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByRole('status')).toContainText('изменил другой сотрудник');
  await expect(card(page)).toContainText('Замена задвижки');
});

test('из СТЭК: сообщение оформляют в черновик, затем подтверждают', async ({ page }) => {
  const m = await mockOutages(page);
  await open(page);
  await page.getByRole('tab', { name: 'Из СТЭК' }).click();
  await expect(page.getByText('Уже оформлено')).toHaveCount(0);
  await page.getByRole('button', { name: 'Оформить' }).click();
  await page.getByLabel('Что отключено').selectOption({ label: 'Горячая вода' });
  await page.getByLabel('Причина').fill('Промывка сетей');
  await page.getByLabel('Начнётся').fill('2026-12-24T09:00');
  await page.getByRole('button', { name: 'Зарегистрировать' }).click();
  await expect.poll(() => sent(m, '/outages')[0]).toMatchObject({ kind: 'planned', source: { kind: 'accounting' }, noticeId: 'n1', plannedStartAt: '2026-12-24T04:00:00.000Z', places: [{ houseId: 'h4' }] });
  await card(page).getByRole('button', { name: 'Подтвердить', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Отключение подтверждено');
});

test('заявка: подтвердить связь или на ремонт прямо из карточки', async ({ page }) => {
  const m = await mockOutages(page);
  await page.setViewportSize({ width: 1700, height: 960 });
  await page.goto('/#/tasks');
  const task = page.getByRole('complementary', { name: 'Карточка заявки' });
  await expect(task).toContainText('Отключение?');
  await expect(task).toContainText('Порыв на вводе');
  await expect(task.getByRole('button', { name: 'Отдать исполнителю' })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/shots/otklyucheniya-task.png' });
  await task.getByRole('button', { name: 'Подтвердить связь' }).click();
  await expect(page.getByRole('status')).toContainText('Связано с отключением');
  expect(sent(m, '/outages/o1/tasks')).toHaveLength(1);
});

test('заявка: ядро не связало — видно почему; с причиной связывается', async ({ page }) => {
  const m = await mockOutages(page);
  m.refuse = { t1: UNSURE };
  await page.setViewportSize({ width: 1700, height: 960 });
  await page.goto('/#/tasks');
  const task = page.getByRole('complementary', { name: 'Карточка заявки' });
  await task.getByRole('button', { name: 'Подтвердить связь' }).click();
  await expect(task).toContainText('Из обращения не понять');
  await expect(task.getByRole('button', { name: 'На ремонт' })).toBeVisible();
  await task.getByRole('textbox', { name: 'Причина связи №1501' }).fill('Воды нет');
  m.wrote('t1');
  await task.getByRole('button', { name: 'Связать с причиной' }).click();
  await expect(task).toContainText('ниже — как она выглядит сейчас');
  await task.getByRole('button', { name: 'Подтвердить связь' }).click();
  await task.getByRole('textbox', { name: 'Причина связи №1501' }).fill('Воды нет');
  await page.screenshot({ path: 'test-results/shots/otklyucheniya-task-note.png' });
  await task.getByRole('button', { name: 'Связать с причиной' }).click();
  await expect(page.getByRole('status')).toContainText('Связано с отключением');
});

test('без полномочий — только просмотр; кадры назначают полномочия', async ({ page }) => {
  await mockOutages(page, ['tasks.view', 'outages.view']);
  await open(page);
  await expect(page.getByRole('button', { name: 'Новое отключение' })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Полномочия' })).toHaveCount(0);
});

test('полномочия: каждое право отдельной записью', async ({ page }) => {
  const m = await mockOutages(page, ['people.view', 'services.view', 'standins.manage']);
  await open(page);
  await page.getByLabel('Кому').selectOption({ label: 'Петров А. С.' });
  await page.getByLabel('Где').selectOption({ label: 'ЖЭУ № 1' });
  await page.getByLabel('Основание').fill('Приказ (проверка)');
  await page.getByLabel('Регистрировать').check();
  await page.getByLabel('Отмечать восстановление').check();
  await page.getByLabel(/Передавать заместителю/).check();
  await page.getByRole('button', { name: 'Назначить' }).click();
  await expect(page.getByRole('cell', { name: 'Отмечать восстановление' })).toBeVisible();
  expect(sent(m, '/delegations').map((b) => [b!.kind, b!.serviceId, b!.toDeputy])).toEqual([['outage_register', 's1', true], ['outage_close', 's1', true]]);
  await page.screenshot({ path: 'test-results/shots/otklyucheniya-powers.png' });
});
