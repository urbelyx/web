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
  expect(call?.body).toEqual({ workTypeId: 'w2', expectedVersion: 1 });
});

test('отдать исполнителю и отменить с причиной', async ({ page }) => {
  const m = await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Аварии/ }).click();
  await page.locator('tr[data-id="t1"]').click();
  await page.getByRole('button', { name: 'Отдать исполнителю' }).click();
  await page.getByRole('radio', { name: /Хасанов/ }).check();
  await page.getByRole('button', { name: 'Отдать', exact: true }).click();
  await expect.poll(() => m.calls.find((c) => c.path === '/tasks/t1/assign')?.body).toEqual({ assigneeId: 'p2', expectedVersion: 1 });
  await page.locator('tr[data-id="t2"]').click();
  await page.getByRole('button', { name: 'Отменить', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Отменить заявку' })).toBeDisabled();
  await page.getByLabel('Ошибка при вводе').check();
  await page.getByRole('button', { name: 'Отменить заявку' }).click();
  await expect.poll(() => m.calls.find((c) => c.path === '/tasks/t2/cancel')?.body).toEqual({ reason: 'Ошибка при вводе', expectedVersion: 1 });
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

test('без выезда, другая служба, номер и история', async ({ page }) => {
  const m = await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Все/ }).click();
  await page.locator('tr[data-id="t5"]').click();
  await expect(page.getByLabel('Карточка заявки').getByText('№1405')).toBeVisible();
  await expect(page.getByText('Отдана: Петров А. С.')).toBeVisible();
  await page.getByRole('button', { name: 'Без выезда' }).click();
  await page.getByLabel('Решено по телефону').check();
  await page.getByLabel('Что ответили жителю').fill('Объяснили, как перезапустить колонку');
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Закрыто без выезда' })).toBeVisible();
  const res = m.calls.find((c) => c.path === '/tasks/t5/resolve');
  expect(res?.body).toEqual({ kind: 'solved_by_phone', note: 'Объяснили, как перезапустить колонку', expectedVersion: 1 });
  await page.locator('tr[data-id="t6"]').click();
  await page.getByRole('button', { name: 'Другая служба' }).click();
  await page.getByLabel('Аварийная').check();
  await page.getByLabel('Почему передать').fill('Передано аварийной устно');
  await page.getByRole('button', { name: 'Передать', exact: true }).click();
  await expect.poll(() => m.calls.find((c) => c.path === '/tasks/t6/transfer')?.body).toEqual({ serviceId: 's3', reason: 'Передано аварийной устно', expectedVersion: 1 });
  const keys = m.calls.filter((c) => /resolve|transfer/.test(c.path));
  expect(keys.length).toBe(2);
  expect(keys[0]?.key).toMatch(/^[0-9a-f-]{36}$/);
  expect(keys[0]?.key).not.toBe(keys[1]?.key);
});

test('заявку изменил другой — понятное сообщение и свежий список', async ({ page }) => {
  const m = await mockCore(page, { stale: true });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Аварии/ }).click();
  await page.locator('tr[data-id="t1"]').click();
  const before = m.calls.filter((c) => c.path === '/tasks').length;
  await page.getByRole('button', { name: 'Отдать исполнителю' }).click();
  await page.getByRole('radio', { name: /Хасанов/ }).check();
  await page.getByRole('button', { name: 'Отдать', exact: true }).click();
  await expect(page.getByText('Заявку только что изменил другой сотрудник')).toBeVisible();
  await expect.poll(() => m.calls.filter((c) => c.path === '/tasks').length).toBeGreaterThan(before);
});

test('поиск по номеру идёт в ядро и находит заявку', async ({ page }) => {
  const m = await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByLabel('Поиск по всем заявкам').fill('№1407');
  await expect(page.getByText('Поиск по всем заявкам: найдено 1')).toBeVisible();
  await expect(page.locator('tr[data-id="t7"]')).toBeVisible();
  expect(m.calls.some((c) => c.path === '/tasks' && c.method === 'GET')).toBe(true);
});

test('нагрузка из ядра: дежурный первым, СТЭК молчит — видно сразу', async ({ page }) => {
  await mockCore(page, { stekDown: true });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  // Агент на связи только что, а звонки ядро последний раз получило 11 декабря: важно второе.
  await expect(page.getByText(/^Звонки из СТЭК не приходят с 11\.12 \d\d:20$/)).toBeVisible();
  await page.getByRole('tab', { name: /Аварии/ }).click();
  await page.locator('tr[data-id="t1"]').click();
  await page.getByRole('button', { name: 'Отдать исполнителю' }).click();
  const first = page.locator('.opts label').first();
  await expect(first).toContainText('Хасанов Т. М.');
  await expect(first).toContainText('на смене');
  await expect(first).toContainText('3 заявки');
});

for (const [bot, line] of [['gone', /^Сообщения из MAX не приходят с 11\.12 \d\d:40$/], ['deaf', /^Сообщения из MAX не приходят$/], ['ok', null]] as const) {
  test(`бот жителей (${bot}): молчим, только если он в порядке, а о СТЭК говорим отдельно`, async ({ page }) => {
    await mockCore(page, { bot });
    await page.setViewportSize({ width: 1100, height: 768 });
    await page.goto('/');
    await expect(page.getByText('СТЭК на связи')).toBeVisible();
    const said = page.getByText(/Сообщения из MAX/);
    if (line) await expect(said).toHaveText(line);
    else await expect(said).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1100);
  });
}

test('после действия над найденной заявкой карточка свежая, без ложного «изменил другой»', async ({ page }) => {
  await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByLabel('Поиск по всем заявкам').fill('№1403');
  await expect(page.getByText('Поиск по всем заявкам: найдено 1')).toBeVisible();
  await page.locator('tr[data-id="t3"]').click();
  await page.getByRole('button', { name: 'Засор канализации' }).click();
  await page.getByRole('button', { name: /^Передать/ }).click();
  const card = page.getByLabel('Карточка заявки');
  await expect(card.getByText('Засор канализации').first()).toBeVisible();
  await expect(card.getByPlaceholder('Найти вид работ')).toHaveCount(0);
  await expect(page.getByText('изменил другой сотрудник')).toHaveCount(0);
});

test('заявку разобрал другой, пока она открыта, — панель говорит об этом', async ({ page }) => {
  const m = await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.locator('tr[data-id="t3"]').click();
  await page.getByRole('button', { name: 'Засор канализации' }).click();
  const x = m.tasks.find((y) => y.id === 't3')!;
  Object.assign(x, { workTypeId: 'w1', serviceId: 's1', needsAttention: false, attentionReason: null, version: 2 });
  await page.getByRole('tab', { name: /Все/ }).click();
  await page.locator('tr[data-id="t3"]').click();
  await expect(page.getByText('Заявку только что изменил другой сотрудник')).toBeVisible({ timeout: 25_000 });
});

test('новая заявка: дом из справочника, вид работ, ключ операции', async ({ page }) => {
  const m = await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Новая заявка' }).click();
  await page.getByLabel('Адрес').fill('Учебная 12');
  await page.getByRole('button', { name: 'ул. Учебная, 12' }).click();
  await page.getByLabel('Квартира').fill('кв. 7');
  await page.getByLabel('Что случилось').fill('Течёт стояк в ванной');
  await page.getByLabel('Карточка заявки').or(page.getByLabel('Новая заявка')).getByRole('button', { name: 'Течь в квартире' }).click();
  await page.screenshot({ path: 'test-results/shots/novaya-1366.png' });
  await page.getByRole('button', { name: 'Создать заявку' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Заявка №1499 создана' })).toBeVisible();
  const c = m.calls.find((x) => x.method === 'POST' && x.path === '/tasks');
  expect(c?.body).toEqual({ title: 'Течь в квартире', workTypeId: 'w3', description: 'Течёт стояк в ванной',
    address: { text: 'ул. Учебная, 12', houseId: 'h12', premise: 'кв. 7' } });
  expect(c?.key).toMatch(/^[0-9a-f-]{36}$/);
});

test('уточнение и ЖЭУ видны в строке и карточке; отбор «нужно уточнить»', async ({ page }) => {
  await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Все/ }).click();
  const row6 = page.locator('tr[data-id="t6"]');
  await expect(row6).toContainText('Засор канализации: засор унитаза');
  await expect(row6).toContainText('дом ЖЭУ № 1');
  await expect(page.locator('tr[data-id="t5"]')).toContainText('без уточнения');
  await page.getByRole('button', { name: /Нужно уточнить/ }).click();
  await expect(row6).toHaveCount(0);
  await expect(page.locator('tr[data-id="t5"]')).toBeVisible();
  await page.getByRole('button', { name: /Нужно уточнить/ }).click();
  await row6.click();
  const card = page.getByLabel('Карточка заявки');
  await expect(card.locator('dd').nth(1)).toHaveText('засор унитаза');
  await expect(card.locator('dd').nth(2)).toHaveText('ЖЭУ № 1');
});

test('выгрузка заявок за период: файл для Excel без телефонов', async ({ page }) => {
  await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Выгрузить' }).click();
  const wait = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Скачать файл' }).click();
  const file = await wait;
  expect(file.suggestedFilename()).toMatch(/^zayavki_\d{4}-\d{2}-\d{2}_\d{4}-\d{2}-\d{2}\.csv$/);
  const text = (await (await file.createReadStream()).toArray()).join('');
  expect(text.startsWith('\uFEFF№;Поступила;Откуда;Адрес')).toBe(true);
  expect(text).toContain('1403;');
  expect(text).not.toContain('+7 900');
  await expect(page.getByRole('status').filter({ hasText: 'Выгружено заявок' })).toBeVisible();
});

test('несколько заявок сразу: назначить отмеченные, каждая своим запросом с версией и ключом', async ({ page }) => {
  const m = await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Все/ }).click();
  await page.getByLabel('Отметить №1403').check();
  await page.getByLabel('Отметить №1404').check();
  await expect(page.getByText('Отмечено 2')).toBeVisible();
  await page.getByLabel('Что сделать с отмеченными').selectOption('assign');
  await page.getByLabel('Кому').selectOption({ label: 'Хасанов Т. М.' });
  await page.getByRole('button', { name: 'Выполнить' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Назначено: 2 заявки' })).toBeVisible();
  const calls = m.calls.filter((c) => /\/tasks\/t[34]\/assign$/.test(c.path));
  expect(calls.map((c) => c.body)).toEqual([{ assigneeId: 'p2', expectedVersion: 1 }, { assigneeId: 'p2', expectedVersion: 1 }]);
  expect(new Set(calls.map((c) => c.key)).size).toBe(2);
  await expect(page.getByText('Отмечено 2')).toBeHidden();
});

test('несколько заявок: отменить без причины нельзя, ошибка одной не мешает другим', async ({ page }) => {
  const m = await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Все/ }).click();
  await page.getByLabel('Отметить все на странице').check();
  await page.getByLabel('Что сделать с отмеченными').selectOption('cancel');
  await expect(page.getByRole('button', { name: 'Выполнить' })).toBeDisabled();
  await page.getByLabel('Причина').fill('Повтор');
  m.tasks.find((t) => t.id === 't4')!.version = 5; // заявку уже изменил другой
  await page.getByRole('button', { name: 'Выполнить' }).click();
  await expect(page.getByRole('alert').filter({ hasText: '№1404' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: /Отменено: \d+ заяв.*не вышло 1/ })).toBeVisible();
});

test('«Как работать»: памятка по роли диспетчера, клавиши и приложение', async ({ page }) => {
  await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/help');
  await expect(page.getByRole('heading', { name: 'Диспетчер: как разбирать заявки' })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Начальник участка/ })).toHaveCount(0);
  await expect(page.getByText('перейти в поиск')).toBeVisible();
  await expect(page.getByRole('link', { name: /edge\.sky-guide\.ru/ })).toBeVisible();
  await page.screenshot({ path: '/tmp/help.png', fullPage: true });
});

test('исправить адрес и описание: PATCH с версией и ключом, карточка остаётся открытой', async ({ page }) => {
  const m = await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Все/ }).click();
  await page.locator('tr[data-id="t5"]').click();
  await page.getByRole('button', { name: 'Исправить' }).click();
  await page.getByLabel('Квартира').fill('кв. 16');
  await page.getByLabel('Что случилось').fill('Нет горячей воды в ванной');
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Адрес и описание исправлены' })).toBeVisible();
  const call = m.calls.find((c) => c.method === 'PATCH' && c.path === '/tasks/t5');
  expect(call?.body).toEqual({ address: { text: 'ул. Учебная, 6', houseId: 'h5', premise: 'кв. 16', entrance: null }, description: 'Нет горячей воды в ванной', expectedVersion: 1 });
  expect(call?.key).toBeTruthy();
  await expect(page.getByRole('heading', { name: /ул\. Учебная, 6, кв\. 16/ })).toBeVisible();
  await expect(page.getByText('изменил другой сотрудник')).toHaveCount(0);
});

test('не доставлено жителям: видно над списком, повтор убирает сообщение', async ({ page }) => {
  const m = await mockCore(page);
  m.failed = [{ id: 'f1', createdAt: new Date().toISOString(), failedAt: new Date().toISOString(), attempts: 5, error: 'чат закрыт', text: 'Заявка №1405 выполнена', taskId: 't5', taskNumber: 1405 }];
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await expect(page.getByText('Не доставлено жителям:')).toBeVisible();
  await page.getByRole('button', { name: 'Показать' }).last().click();
  await expect(page.getByText('чат закрыт')).toBeVisible();
  await page.getByRole('button', { name: 'Отправить ещё раз' }).click();
  await expect(page.getByText('Не доставлено жителям:')).toBeHidden();
  expect(m.calls.some((c) => c.method === 'POST' && c.path === '/resident-messages/failed/f1/retry')).toBe(true);
});
