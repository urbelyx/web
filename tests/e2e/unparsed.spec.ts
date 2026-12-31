import { expect, test, type Page } from '@playwright/test';
import { mockCore, type Mock, type Unread } from './mock';
import { mockSignals, signal } from './mockSignals';

declare const process: { env: Record<string, string | undefined> };
const at = (m: number) => new Date(Date.now() + m * 60000).toISOString();
const message = (id: string, over: Partial<Unread> = {}): Unread => ({
  id, receivedAt: at(-6), sentAt: at(-7), text: 'Капает кран на кухне, Учебная 12 кв 31', about: 'message', photos: 0, danger: false, attempts: 4, reason: 'failed',
  residentName: 'Тест Житель', phone: '+7 900 000-00-01', waitsAnswer: true, ...over });
const bar = (page: Page) => page.getByLabel('Неразобранные сообщения жителей');
const closes = (m: Mock) => m.calls.filter((c) => c.path.endsWith('/close')).map((c) => c.body);

async function open(page: Page, unread: Unread[]) {
  const m = await mockCore(page);
  m.unread = unread;
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/');
  return m;
}

async function fill(page: Page) {
  const form = page.getByLabel('Новая заявка');
  await form.getByLabel('Адрес').fill('Учебная 12');
  await form.getByRole('button', { name: 'ул. Учебная, 12' }).click();
  await form.getByRole('button', { name: 'Течь в квартире' }).click();
  await form.getByRole('button', { name: 'Создать заявку' }).click();
  return form;
}

test('диспетчер читает сообщение, заводит заявку его словами, и оно уходит из списка', async ({ page }) => {
  const first = message('u1', { text: 'Пахнет газом, Учебная 12', danger: true, photos: 2 });
  const m = await open(page, [first, message('u2')]);
  await expect(bar(page)).toContainText('2 сообщения от жителей программа не разобрала. С признаком опасности: 1.');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/unparsed.png` });
  await bar(page).getByRole('button', { name: 'Завести заявку' }).first().click();
  const form = page.getByLabel('Новая заявка');
  await expect(form.getByLabel('Что случилось')).toHaveValue('Пахнет газом, Учебная 12');
  await expect(form.getByLabel('Телефон жителя')).toHaveValue('+7 900 000-00-01');
  await expect(form).toContainText('Снимков в сообщении: 2');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/unparsed-new.png` });
  await fill(page);
  await expect(page.getByText('Заявка №1499 создана, жителю отправлен номер')).toBeVisible();
  await expect(bar(page)).toContainText('1 сообщение от жителей');
  expect(closes(m)).toEqual([{ taskId: 't99' }]);
  // Срок считается с того времени, когда житель написал.
  const made = m.calls.find((c) => c.path === '/tasks' && c.method === 'POST')!.body as { receivedAt?: string };
  expect(made.receivedAt).toBe(first.sentAt);
});

test('заявка создана, а связать не вышло: повтор второй заявки не создаёт', async ({ page }) => {
  const m = await open(page, [message('u1')]);
  m.closeFails = 1;
  await bar(page).getByRole('button', { name: 'Завести заявку' }).click();
  const form = await fill(page);
  await expect(form.getByRole('alert')).toContainText('Заявка №1499 создана, но сообщение жителя к ней не приложено');
  await form.getByRole('button', { name: 'Создать заявку' }).click();
  await expect(page.getByText('жителю отправлен номер')).toBeVisible();
  expect(m.calls.filter((c) => c.path === '/tasks' && c.method === 'POST')).toHaveLength(1);
});

test('сообщение уже закрыл другой: диспетчер узнаёт, что может быть вторая заявка', async ({ page }) => {
  const m = await open(page, [message('u1')]);
  await bar(page).getByRole('button', { name: 'Завести заявку' }).click();
  m.unread = [];
  await fill(page);
  await expect(page.getByText('проверьте, нет ли второй заявки')).toBeVisible();
});

test('отвечать нечему: закрыть без заявки можно со второго нажатия; кнопка и снимок без слов описаны', async ({ page }) => {
  const m = await open(page, [message('u1', { text: null, about: 'button', residentName: null, phone: null, waitsAnswer: false }), message('u2', { text: null, about: 'attachment', photos: 1 })]);
  await expect(bar(page)).toContainText('Нажал кнопку');
  await expect(bar(page)).toContainText('Прислал вложение без слов, снимков: 1');
  await bar(page).getByRole('button', { name: 'Заявка не нужна' }).first().click();
  expect(closes(m)).toEqual([]);
  await bar(page).getByRole('button', { name: 'Да, закрыть' }).click();
  await expect(bar(page)).toContainText('1 сообщение');
  expect(closes(m)).toEqual([{}]);
});

test('закрыть без заявки: житель получит причину, без неё кнопка не нажимается; черта «просит диспетчера» видна', async ({ page }) => {
  const m = await open(page, [message('u1', { reason: 'asked', text: 'Не работает' }), message('u2')]);
  await expect(bar(page)).toContainText('2 сообщения от жителей. Из них ждут ответа диспетчера: 1.');
  await expect(bar(page)).toContainText('житель просит ответить диспетчера');
  await bar(page).getByRole('button', { name: 'Заявка не нужна' }).first().click();
  const send = bar(page).getByRole('button', { name: 'Отправить и закрыть' });
  await expect(send).toBeDisabled();
  await bar(page).getByLabel('Попросить уточнить').check();
  await expect(send).toBeDisabled();
  await bar(page).getByLabel('Что уточнить').fill('Что именно не работает?');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/unparsed-close.png` });
  await send.click();
  await expect(bar(page)).toContainText('1 сообщение');
  await bar(page).getByRole('button', { name: 'Заявка не нужна' }).click();
  await bar(page).getByLabel('Решили по телефону').check();
  await send.click();
  await expect(bar(page)).toHaveCount(0);
  expect(closes(m)).toEqual([{ reason: 'clarify', text: 'Что именно не работает?' }, { reason: 'by_phone' }]);
});

test('много обычных сообщений список заявок не закрывают; ничего нет — ничего и не показано', async ({ page }) => {
  await open(page, ['u1', 'u2', 'u3', 'u4', 'u5'].map((id) => message(id)));
  await expect(bar(page)).toContainText('5 сообщений');
  await expect(bar(page).getByRole('listitem')).toHaveCount(0);
  await bar(page).getByRole('button', { name: 'Показать' }).click();
  await expect(bar(page).getByRole('listitem')).toHaveCount(5);
  await open(page, []);
  await expect(page.locator('tr[data-id="t3"]')).toBeVisible();
  await expect(bar(page)).toHaveCount(0);
});

test('разбор встал: видно, с какого времени и сколько; короткая задержка не показывается', async ({ page }) => {
  const m = await mockCore(page);
  m.waiting = { count: 3, oldestAt: at(-1) };
  await page.goto('/');
  await expect(page.locator('tr[data-id="t3"]')).toBeVisible();
  await expect(page.getByText('записаны, но не разбираются')).toHaveCount(0);
  m.waiting = { count: 12, oldestAt: at(-9) };
  await page.reload();
  await expect(page.getByText('записаны, но не разбираются')).toBeVisible();
});

test('из «Сигналов» к сообщению один шаг', async ({ page }) => {
  const m = await mockCore(page);
  m.unread = [message('u1')];
  await mockSignals(page, [signal('s1', { kind: 'unparsed', taskId: null, taskNumber: null, addressText: null, title: 'Сообщение жителя не разобрано', canConfirm: false, dangers: [], dangerAt: null })]);
  await page.goto('/#/signals');
  await expect(page.getByText('Прочитайте сообщение')).toBeVisible();
  await page.getByRole('button', { name: 'Прочитать в «Заявках»' }).click();
  await expect(bar(page)).toContainText('Капает кран');
});
