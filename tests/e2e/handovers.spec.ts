import { expect, test, type Page } from '@playwright/test';
import { mockCore, type Mock } from './mock';

// Передача заявки между службами с согласием (владелец, 23.12). Адреса и имена выдуманные.
const CHIEF = ['tasks.view', 'tasks.assign', 'tasks.handover', 'tasks.resolve', 'tasks.cancel', 'people.view', 'services.view'];
const soon = (m: number) => new Date(Date.now() + m * 60_000).toISOString();
const NONE = { answerReason: null, answeredByName: null, answeredAt: null, decidedServiceId: null, decidedServiceName: null, decisionReason: null, decidedByName: null, decidedAt: null };
const hand = (over: Record<string, unknown> = {}) => ({
  id: 'x1', state: 'waiting', cause: null, fromServiceId: 's1', fromServiceName: 'ЖЭУ № 1', toServiceId: 's3', toServiceName: 'Аварийная', reason: 'Кабель в подвале, это электрики',
  requestedBy: 'u', requestedByName: 'Сафин Р. Р.', requestedAt: soon(-5), respondBy: soon(25), ...NONE, canAnswer: false, canWithdraw: false, canSettle: false,
  task: { id: 't10', number: 1410, version: 1, title: 'Нет света', description: 'Искрит щиток, звонить [телефон скрыт]', address: { text: 'ул. Учебная, 2' }, status: 'assigned', dueAt: soon(300), emergency: false }, ...over });
type Hand = ReturnType<typeof hand>;

async function enter(page: Page, grants: string[], scope: 'service' | 'org', items: Hand[] = []): Promise<Mock & { hands: Hand[] }> {
  const m = Object.assign(await mockCore(page), { hands: items });
  await page.route('**/api/me', (r) => r.fulfill({ json: { userId: 'u', orgId: 'o', name: 'Проверка', roles: ['chief'], grants: grants.map((permission) => ({ permission, scope, ...(scope === 'service' && { serviceIds: ['s1'] }) })),
    memberships: scope === 'org' ? [] : [{ serviceId: 's1', serviceName: 'ЖЭУ № 1', position: 'chief' }] } }));
  if (scope === 'service') await page.route('**/api/services', (r) => r.fulfill({ json: { items: [{ id: 's1', title: 'ЖЭУ № 1', isDefault: false }] } }));
  await page.route('**/api/handovers**', (r) => {
    const open = new URL(r.request().url()).searchParams.get('open') !== 'false';
    const list = m.hands.filter((h) => ['waiting', 'dispute'].includes(h.state) === open);
    return r.fulfill({ json: { items: list, nextCursor: null, counts: { incoming: list.filter((h) => h.canAnswer).length, outgoing: 0, disputes: list.filter((h) => h.state === 'dispute').length } } });
  });
  await page.route('**/api/handovers/services', (r) => r.fulfill({ json: { items: [{ id: 's1', title: 'ЖЭУ № 1' }, { id: 's2', title: 'ЖЭУ № 2' }, { id: 's3', title: 'Аварийная' }] } }));
  await page.route('**/api/handovers/x1/*', (r) => {
    const step = r.request().url().split('/').pop()!;
    m.calls.push({ method: 'POST', path: `/handovers/x1/${step}`, body: r.request().postDataJSON(), key: r.request().headers()['idempotency-key'] });
    Object.assign(m.hands[0]!, { state: { accept: 'accepted', decline: 'dispute', withdraw: 'withdrawn', settle: 'settled' }[step], canAnswer: false, canWithdraw: false, canSettle: false });
    return r.fulfill({ json: m.hands[0] });
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  return m;
}
const card = (page: Page) => page.getByLabel('Карточка заявки');
const pick = async (page: Page, id: string) => { await page.getByRole('tab', { name: /^В работе/ }).click(); await page.locator(`tr[data-id="${id}"]`).click(); };
const wide = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test('начальник просит другую службу: причина обязательна, сразу не передаёт', async ({ page }) => {
  const m = await enter(page, CHIEF, 'service');
  await page.route('**/api/tasks/t10/handovers', (r) => {
    m.calls.push({ method: 'POST', path: 'ask', body: r.request().postDataJSON(), key: r.request().headers()['idempotency-key'] });
    Object.assign(m.tasks.find((t) => t.id === 't10')!, { handover: { id: 'x1', state: 'waiting', toServiceId: 's3', toServiceName: 'Аварийная', respondBy: soon(25) } });
    return r.fulfill({ status: 201, json: hand() });
  });
  await pick(page, 't10');
  await card(page).getByRole('button', { name: 'Другая служба' }).click();
  await expect(card(page).getByRole('radio')).toHaveCount(2);
  const send = card(page).getByRole('button', { name: 'Попросить принять' });
  await card(page).getByRole('radio', { name: 'Аварийная' }).check();
  await expect(card(page).getByRole('button', { name: 'Напишите, почему' })).toBeDisabled();
  await card(page).getByLabel('Почему передать').fill('Искрит щиток');
  await send.click();
  await expect(page.getByText('Просьба отправлена: Аварийная')).toBeVisible();
  const ask = m.calls.find((c) => c.path === 'ask')!;
  expect(ask.body).toEqual({ serviceId: 's3', reason: 'Искрит щиток', expectedVersion: 1 });
  expect(ask.key).toBeTruthy();
  expect(m.calls.some((c) => c.path === '/tasks/t10/transfer')).toBe(false);
  await page.locator('tr[data-id="t10"]').click();
  await expect(card(page).getByText('Ждём ответа: Аварийная')).toBeVisible();
  await expect(send).toHaveCount(0);
  await expect(card(page).getByText('изменил другой сотрудник')).toHaveCount(0);
});

test('карточка с открытой просьбой: видно, кого ждём, второй раз просить нельзя, можно отозвать', async ({ page }) => {
  const m = await enter(page, CHIEF, 'service', [hand({ canWithdraw: true })]);
  Object.assign(m.tasks.find((t) => t.id === 't10')!, { handover: { id: 'x1', state: 'waiting', toServiceId: 's3', toServiceName: 'Аварийная', respondBy: soon(25) } });
  await page.reload();
  await pick(page, 't10');
  const box = card(page).getByLabel('Передача в другую службу');
  await expect(box).toContainText('Ждём ответа: Аварийная');
  await expect(box).toContainText('Кабель в подвале');
  await expect(card(page).getByRole('button', { name: 'Другая служба' })).toHaveCount(0);
  await box.getByRole('button', { name: 'Отозвать просьбу' }).click();
  await expect.poll(() => m.calls.some((c) => c.path === '/handovers/x1/withdraw')).toBe(true);
});

test('принимающая служба: число в меню, отказ только с причиной', async ({ page }) => {
  const m = await enter(page, CHIEF, 'service', [hand({ canAnswer: true, fromServiceId: 's3', fromServiceName: 'Аварийная', toServiceId: 's1', toServiceName: 'ЖЭУ № 1' })]);
  await expect(page.getByRole('link', { name: 'Передачи' }).locator('em')).toHaveText('1');
  await page.getByRole('link', { name: 'Передачи' }).click();
  const row = page.getByRole('table', { name: 'Передачи между службами' }).locator('tbody tr');
  await expect(row).toContainText('телефон скрыт');
  expect(await wide(page)).toBe(true);
  await row.getByRole('button', { name: 'Отказаться…' }).click();
  await expect(row.getByRole('button', { name: 'Отказаться', exact: true })).toBeDisabled();
  await row.getByLabel('Почему отказываетесь').fill('Щиток на балансе электриков');
  await row.getByRole('button', { name: 'Отказаться', exact: true }).click();
  await expect.poll(() => m.calls.find((c) => c.path === '/handovers/x1/decline')?.body).toEqual({ reason: 'Щиток на балансе электриков' });
  await expect(row.getByText('Решает диспетчер')).toBeVisible();
});

test('диспетчер решает спор: видит причину отказа, выбирает службу и пишет почему', async ({ page }) => {
  const m = await enter(page, CHIEF, 'org', [hand({ state: 'dispute', cause: 'declined', answerReason: 'Не наш щиток', respondBy: null, canSettle: true })]);
  await expect(page.getByRole('link', { name: 'Передачи' }).locator('em')).toHaveText('1');
  await page.getByRole('link', { name: 'Передачи' }).click();
  const row = page.getByRole('table', { name: 'Передачи между службами' }).locator('tbody tr');
  await expect(row).toContainText('Служба отказалась: Не наш щиток');
  await row.getByRole('button', { name: 'Решить…' }).click();
  await row.getByLabel('Кто делает').selectOption({ label: 'ЖЭУ № 2' });
  await row.getByLabel('Почему такое решение').fill('Дом перевели');
  await page.setViewportSize({ width: 1100, height: 768 });
  expect(await wide(page)).toBe(true);
  await row.getByRole('button', { name: 'Сохранить решение' }).click();
  await expect.poll(() => m.calls.find((c) => c.path === '/handovers/x1/settle')?.body).toEqual({ serviceId: 's2', reason: 'Дом перевели' });
  await expect(page.getByText('Открытых передач нет')).toBeVisible();
  await page.getByRole('tab', { name: 'Завершённые' }).click();
  await expect(row).toContainText('Решил диспетчер');
});

test('директор видит передачи без кнопок, мастер раздела не видит', async ({ page }) => {
  await enter(page, ['tasks.view'], 'org', [hand()]);
  await page.getByRole('link', { name: 'Передачи' }).click();
  await expect(page.getByRole('table', { name: 'Передачи между службами' }).locator('tbody tr')).toContainText('Ждёт ответа');
  await expect(page.getByRole('table').getByRole('button')).toHaveCount(0);
  await page.route('**/api/me', (r) => r.fulfill({ json: { userId: 'u', orgId: 'o', name: 'М', roles: ['master'], grants: [{ permission: 'tasks.view', scope: 'service', serviceIds: ['s1'] }], memberships: [{ serviceId: 's1', serviceName: 'ЖЭУ № 1', position: 'master' }] } }));
  await page.reload();
  await expect(page.getByRole('link', { name: 'Заявки' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Передачи' })).toHaveCount(0);

});
