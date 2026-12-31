import { expect, test, type Page } from '@playwright/test';
import { mockCore } from './mock';

// Житель сказал сразу о двух бедах: диспетчер отделяет вторую в связанную заявку. Данные выдуманные.
const card = (page: Page) => page.getByLabel('Карточка заявки');
const open = async (page: Page, id: string) => { await page.getByRole('tab', { name: /^Все/ }).click(); await page.locator(`tr[data-id="${id}"]`).click(); };

test('разделить: вид работ и слова, связь видна у обеих', async ({ page }) => {
  const m = await mockCore(page);
  const one = m.tasks.find((x) => x.id === 't5')! as unknown as Record<string, unknown>;
  let body: unknown;
  await page.route('**/api/tasks/t5/split', (route) => {
    body = route.request().postDataJSON();
    const link = (x: Record<string, unknown>, first: boolean) => ({ id: x.id, number: x.number, title: 'Вид работ', serviceName: 'ЖЭУ № 1', status: 'new', first });
    const part = { ...one, id: 't99', number: 1499, version: 1, status: 'new', description: 'Не горит лампа', linked: [link(one, true)] };
    m.tasks.push(part as never);
    Object.assign(one, { version: Number(one.version) + 1, linked: [link(part, false)] });
    return route.fulfill({ status: 201, json: part });
  });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/');
  await open(page, 't5');
  await card(page).getByRole('button', { name: 'Разделить' }).click();
  await expect(card(page).getByRole('button', { name: 'Выберите вид работ' })).toBeDisabled();
  await card(page).locator('.chips button').first().click();
  await expect(card(page).getByRole('button', { name: 'Создать вторую заявку' })).toBeDisabled();
  await card(page).getByLabel('Что именно не так').fill('Не горит лампа');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-split.png` });
  await card(page).getByRole('button', { name: 'Создать вторую заявку' }).click();
  await expect(page.getByText(/Создана заявка №1499, связана с №/)).toBeVisible();
  expect(body).toMatchObject({ description: 'Не горит лампа' });
  await open(page, 't5');
  const linked = card(page).getByRole('region', { name: 'Из того же обращения' });
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-linked.png` });
  await linked.getByRole('button', { name: /№1499/ }).click();
  await expect(card(page).getByText('переписка с жителем здесь')).toBeVisible();
});

test('не диспетчеру «Разделить» не показываем', async ({ page }) => {
  await mockCore(page);
  await page.route('**/api/me', (r) => r.fulfill({ json: { userId: 'u', orgId: 'o', name: 'Проверка', roles: ['chief'],
    grants: ['tasks.view', 'tasks.create', 'tasks.assign', 'tasks.handover', 'tasks.cancel', 'services.view'].map((permission) => ({ permission, scope: 'service', serviceIds: ['s1', 's2', 's3'] })), memberships: [{ serviceId: 's1', serviceName: 'ЖЭУ № 1', position: 'chief' }] } }));
  await page.goto('/');
  await open(page, 't5');
  await expect(card(page).getByRole('button', { name: 'Отменить' })).toBeVisible();
  await expect(card(page).getByRole('button', { name: 'Разделить' })).toHaveCount(0);
});
