import { expect, test, type Page } from '@playwright/test';
import { mockCore, type Mock } from './mock';

// Мастер делает заявку, назначенную на него самого. Чужую работу панель отмечать не предлагает.
const MASTER = ['tasks.view', 'tasks.assign', 'tasks.complete', 'tasks.confirm', 'people.view', 'services.view'];
const card = (page: Page) => page.getByLabel('Карточка заявки');

async function enter(page: Page, over: Record<string, unknown>, grants = MASTER): Promise<Mock> {
  const m = await mockCore(page);
  m.tasks = m.tasks.filter((t) => t.id === 't1').map((t) => ({ ...t, status: 'assigned', assigneeId: 'u', ...over }) as unknown as typeof t);
  await page.route('**/api/me', (r) => r.fulfill({ json: { userId: 'u', orgId: 'o', name: 'Проверка', roles: ['master'],
    grants: grants.map((permission) => ({ permission, scope: 'service', serviceIds: ['s1'] })), memberships: [{ serviceId: 's1', serviceName: 'ЖЭУ № 1', position: 'master' }] } }));
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /^Все/ }).click();
  await page.locator('tr[data-id="t1"]').click();
  return m;
}
const sent = (m: Mock, action: string) => m.calls.find((c) => c.path === `/tasks/t1/${action}`);

test('мастер начинает и выполняет свою заявку, но не принимает её', async ({ page }) => {
  const m = await enter(page, {});
  await card(page).getByRole('button', { name: 'Начать работу' }).click();
  await expect.poll(() => sent(m, 'start')?.body).toEqual({ expectedVersion: 1 });
  expect(sent(m, 'start')?.key).toBeTruthy();
  await expect(card(page).getByRole('button', { name: 'Начать работу' })).toHaveCount(0);
  await card(page).getByRole('button', { name: 'Выполнить' }).click();
  await expect(card(page).getByRole('button', { name: 'Отправить отчёт' })).toBeDisabled();
  await card(page).getByLabel('Что сделано').fill('Заменил кран');
  await page.screenshot({ path: 'test-results/shots/svoya-zayavka-1366.png' });
  await card(page).getByRole('button', { name: 'Отправить отчёт' }).click();
  await expect.poll(() => sent(m, 'complete')?.body).toEqual({ note: 'Заменил кран', expectedVersion: 2 });
  await expect(card(page).getByText('Принять её должен другой сотрудник')).toBeVisible();
});

test('заявка назначена другому или права нет: кнопок нет', async ({ page }) => {
  await enter(page, { assigneeId: 'p1' });
  await expect(card(page).getByRole('button', { name: 'Отдать другому' })).toBeVisible();
  for (const name of ['Начать работу', 'Выполнить']) await expect(card(page).getByRole('button', { name })).toHaveCount(0);
});

test('без права на выполнение своя заявка только смотрится', async ({ page }) => {
  await enter(page, {}, MASTER.filter((x) => x !== 'tasks.complete'));
  await expect(card(page).getByRole('button', { name: 'Отдать другому' })).toBeVisible();
  await expect(card(page).getByRole('button', { name: 'Выполнить' })).toHaveCount(0);
});

test('отключение света: без показаний и пломбы отчёт не уйдёт', async ({ page }) => {
  const fieldWork = { kind: 'cutoff', action: 'Отключить электроэнергию', debt: null, months: 3, powerOffSince: null, noticeDeliveredOn: null, noticeMethod: null, allowedFrom: null,
    requires: { meterReading: true, sealNumber: true }, outcomes: [{ code: 'done', label: 'Отключено' }, { code: 'no_access', label: 'Нет доступа' }], result: null, enteredAt: null };
  const m = await enter(page, { status: 'in_progress', fieldWork });
  await card(page).getByRole('button', { name: 'Выполнить' }).click();
  await card(page).getByLabel('Отключено').check();
  await card(page).getByLabel('Показания счётчика').fill('12345');
  await expect(card(page).getByText('Укажите номер пломбы')).toBeVisible();
  await card(page).getByLabel('Номер пломбы').fill('А-77');
  await card(page).getByRole('button', { name: 'Отправить отчёт' }).click();
  await expect.poll(() => sent(m, 'complete')?.body).toEqual({ note: 'Отключено', fieldResult: { outcome: 'done', meterReading: '12345', sealNumber: 'А-77' }, expectedVersion: 1 });
});

test('мастер ЖЭУ № 1, в Аварийной он работник: в чужой службе только своя работа, без раздачи и отмены', async ({ page }) => {
  const m = await mockCore(page);
  m.tasks = m.tasks.filter((t) => t.id === 't1').map((t) => ({ ...t, status: 'assigned', assigneeId: 'u', serviceId: 's3' }) as unknown as typeof t);
  await page.route('**/api/me', (r) => r.fulfill({ json: { userId: 'u', orgId: 'o', name: 'Проверка', roles: ['master'],
    grants: MASTER.map((permission) => ({ permission, scope: 'service', serviceIds: ['s1'] })),
    memberships: [{ serviceId: 's1', serviceName: 'ЖЭУ № 1', position: 'master' }, { serviceId: 's3', serviceName: 'Аварийная', position: 'worker' }] } }));
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /^Все/ }).click();
  await page.locator('tr[data-id="t1"]').click();
  await expect(card(page).getByRole('button', { name: 'Начать' })).toBeVisible();
  await expect(card(page).getByRole('button', { name: /Отдать/ })).toHaveCount(0);
});
