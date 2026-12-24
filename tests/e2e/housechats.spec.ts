import { expect, test } from '@playwright/test';
import { mockAdmin } from './mockAdmin';
import { mockCore } from './mock';

// Выдуманные чаты и дома.
const chat = (id: string, over: object) => ({ id, channel: 'max', title: null, state: 'unlinked', houseId: null, addressText: null, botPresent: true, lastMessageAt: '2026-12-21T10:00:00Z', suggestedHouse: null, ...over });
const SETTINGS = { emergencyThreshold: 3, houseChats: true, houseChatReporters: 3, houseChatHazardReporters: 2, houseChatWindowMinutes: 120, houseChatDailyTasks: 3 };

test('домовые чаты: подсказка дома, выбор дома вручную, скрыть; пороги с проверкой', async ({ page }) => {
  const m = await mockAdmin(page, ['self.view', 'settings.manage']);
  const chats = [chat('c1', { title: 'Соседи, Учебная 1', suggestedHouse: { id: 'h1', addressText: 'ул. Учебная, 1' } }), chat('c2', { title: 'Наш дом' }), chat('c3', { lastMessageAt: null, botPresent: false })];
  const s: Record<string, unknown> = { ...SETTINGS };
  await page.route(/\/api\/(house-chats|settings)/, (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, '');
    const body = route.request().postDataJSON() as { houseId: string | null; hidden: boolean } | null;
    m.calls.push({ method: route.request().method(), path, body });
    if (path === '/settings') { if (body) Object.assign(s, body); return route.fulfill({ json: s }); }
    const c = chats.find((x) => path.endsWith(x.id));
    if (!c) return route.fulfill({ json: { items: chats } });
    Object.assign(c, { houseId: body!.houseId, state: body!.hidden ? 'hidden' : body!.houseId ? 'linked' : 'unlinked', addressText: body!.houseId ? 'ул. Учебная, 2' : null });
    return route.fulfill({ json: c });
  });
  const puts = () => m.calls.filter((c) => c.method === 'PUT').map((c) => [c.path, c.body]);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/houses');
  await page.getByRole('tab', { name: 'Домовые чаты' }).click();
  await expect(page.getByText('похоже, ул. Учебная, 1')).toBeVisible();
  await page.screenshot({ path: 'test-results/house-chats.png' });
  await page.getByRole('button', { name: 'Привязать' }).click();
  await expect.poll(puts).toEqual([['/house-chats/c1', { houseId: 'h1', hidden: false }]]);
  const second = page.locator('tr', { hasText: 'Наш дом' });
  await second.getByRole('button', { name: 'Выбрать дом' }).click();
  await second.getByLabel('Адрес дома').fill('учебная 2');
  await second.getByRole('button', { name: 'Найти' }).click();
  await second.getByRole('button', { name: 'ул. Учебная, 2' }).click();
  await expect(second.getByRole('button', { name: 'Отвязать' })).toBeVisible();
  await page.locator('tr', { hasText: 'Чат без названия' }).getByRole('button', { name: 'Скрыть' }).click();
  await expect(page.getByText('скрыт, не домовой')).toBeVisible();
  expect(puts()[2]).toEqual(['/house-chats/c3', { houseId: null, hidden: true }]);

  await page.goto('/#/settings');
  await page.getByLabel('Жителей для заявки').fill('1');
  await expect(page.getByText('Жителей для заявки: от 2 до 50')).toBeVisible();
  await page.getByLabel('Жителей для заявки').fill('5');
  await page.getByRole('form', { name: 'Пороги домовых чатов' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/house-chat-limits.png' });
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect.poll(() => m.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ houseChatReporters: 5 });
});

test('карточка дома показывает темы чата без имён', async ({ page }) => {
  await mockAdmin(page, ['self.view', 'accounts.view']);
  const topic = (over: object) => ({ id: 'q1', problem: 'no_water', title: 'Нет воды', summary: 'Нет холодной воды во 2 подъезде', zone: 'ours', hazard: false, status: 'open', reason: 'few_reporters', reporters: 2,
    firstAt: '2026-12-21T08:00:00Z', lastAt: '2026-12-21T10:00:00Z', taskId: null, taskNumber: null, ...over });
  await page.route(/\/api\/(accounts|houses\/h1)/, (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, '');
    if (path.endsWith('/standing')) return route.fulfill({ json: { kind: 'own', source: 'records', serviceId: 's1', partner: null, serving: [], records: [], history: [] } });
    if (path === '/accounts') return route.fulfill({ json: { total: 1, items: [{ id: 'a1', number: '900001', houseId: 'h1', address: 'ул. Учебная, 1', premise: '7', active: true }] } });
    if (path === '/accounts/a1') return route.fulfill({ json: { id: 'a1', number: '900001', houseId: 'h1', address: 'ул. Учебная, 1', premise: '7', active: true, phones: [], payments: [], meters: [], tasks: [], debt: null, receipt: null, payerName: null, payerDeceased: false, entrance: null, floor: null, serviceName: null, botLink: null, dataAt: null } });
    if (path.endsWith('/card')) return route.fulfill({ json: { id: 'h1', address: 'ул. Учебная, 1', serviceName: 'ЖЭУ № 1', floors: 5, entrances: 4, builtYear: 1980, accounts: 80, debtors: { accounts: 0, amount: 0 }, metersOverdue: 0, openTasks: 1, tasks: [] } });
    return route.fulfill({ json: { items: [{ id: 'c1', title: 'Соседи', lastMessageAt: '2026-12-21T10:00:00Z', topics: [topic({}), topic({ id: 'q2', summary: 'Запах газа в подъезде', hazard: true, status: 'task', reason: null, taskId: 't9', taskNumber: 712, reporters: 4 })] }] } });
  });
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('/#/accounts');
  await page.getByLabel('Найти лицевой счёт').fill('900001');
  await page.getByText('ул. Учебная, 1, кв. 7').click();
  await page.getByRole('button', { name: 'Карточка дома' }).click();
  await expect(page.getByRole('heading', { name: 'Домовой чат «Соседи»' })).toBeVisible();
  await expect(page.getByText('жителей 2 · заявки нет: пока мало жителей')).toBeVisible();
  await expect(page.getByText('возможна опасность · жителей 4 · заявка №712')).toBeVisible();
  await page.screenshot({ path: 'test-results/house-talk.png' });
});

test('заявка из домового чата: пометка «Создано ИИ» в списке и карточке', async ({ page }) => {
  const m = await mockCore(page);
  Object.assign(m.tasks.find((x) => x.id === 't3')!, { aiCreated: true, reports: 3, source: { kind: 'messenger', externalId: 'max:house-chat:q1' }, applicantPhone: null });
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Все/ }).click();
  const row = page.locator('tr[data-id="t3"]');
  await expect(row.getByText('Создано ИИ')).toBeVisible();
  await row.click();
  await expect(page.locator('dd', { hasText: 'домовой чат MAX' }).getByText('Создано ИИ')).toBeVisible();
  await page.screenshot({ path: 'test-results/ai-created.png' });
});
