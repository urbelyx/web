import { expect, test, type Page } from '@playwright/test';
import { mockAdmin, type AdminMock } from './mockAdmin';

// Замещения (владелец, 23.12). Имена выдуманные.
const at = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString();
const duty = (personId: string, personName: string, available = true) => ({ personId, personName, available, reason: available ? null : 'vacation' });

async function open(page: Page, scope: 'org' | 'service'): Promise<AdminMock> {
  const m = await mockAdmin(page, []);
  await page.route('**/api/me', (r) => r.fulfill({ json: { userId: 'u', orgId: 'o', name: 'Проверка', roles: ['personnel'],
    grants: ['people.view', 'services.view', 'standins.manage'].map((permission) => ({ permission, scope, ...(scope === 'service' && { serviceIds: ['s1'] }) })), memberships: scope === 'org' ? [] : [{ serviceId: 's1', serviceName: 'ЖЭУ № 1', position: 'chief' }] } }));
  await page.route('**/api/services/*/responsible', (r) => r.fulfill({ json: r.request().url().includes('/s1/')
    ? { chiefs: [duty('c1', 'Начальников П. П.', false)], deputies: [{ ...duty('p2', 'Хасанов Т. М.'), automatic: true }], acceptors: [duty('c1', 'Начальников П. П.', false), duty('p2', 'Хасанов Т. М.')] }
    : { chiefs: [], deputies: [], acceptors: [] } }));
  await page.route('**/api/services/*/stand-ins', (r) => {
    if (r.request().method() === 'POST') { m.calls.push({ method: 'POST', path: 'create', body: r.request().postDataJSON() }); return r.fulfill({ status: 201, json: {} }); }
    const row = { serviceId: 's1', createdBy: null, createdAt: at(-3), endedAt: null, endedBy: null, endReason: null, reason: 'Приказ 7' };
    return r.fulfill({ json: { items: [{ ...row, id: 'a1', personId: 'p2', personName: 'Хасанов Т. М.', kind: 'deputy', state: 'active', startsAt: at(-2), endsAt: at(5) },
      { ...row, id: 'a2', personId: 'p1', personName: 'Петров А. С.', kind: 'acceptance', state: 'active', startsAt: at(-2), endsAt: null }] } });
  });
  await page.route('**/api/services/*/stand-ins/*/end', (r) => { m.calls.push({ method: 'POST', path: 'end', body: r.request().postDataJSON() }); return r.fulfill({ json: {} }); });
  await page.route('**/api/services/*/deputy-order', (r) => {
    if (r.request().method() === 'PUT') m.calls.push({ method: 'PUT', path: 'order', body: r.request().postDataJSON() });
    return r.fulfill({ json: { items: [{ personId: 'p2', personName: 'Хасанов Т. М.' }] } });
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/standins');
  return m;
}
const card = (page: Page) => page.getByLabel('Замещения службы');

test('кто отвечает сейчас: отпуск начальника, замена по порядку, «Принять некому»', async ({ page }) => {
  await open(page, 'org');
  const table = page.getByRole('table', { name: 'Кто отвечает за службы' });
  await expect(table.locator('tr', { hasText: 'ЖЭУ № 1' })).toContainText('отпуск');
  await expect(table.locator('tr', { hasText: 'ЖЭУ № 1' })).toContainText('по порядку');
  await expect(table.locator('tr', { hasText: 'Аварийная' })).toContainText('Принять некому');
});

test('в службе некому принимать работу: предупреждение здесь и в «Сотрудниках»; отпуск начальника его не вызывает', async ({ page }) => {
  await open(page, 'org');
  const warning = page.getByRole('status', { name: 'Некому принимать работу' });
  await expect(warning).toContainText('Некому принимать работу: Диспетчерская, Аварийная.');
  await expect(warning).not.toContainText('ЖЭУ № 1');
  await page.goto('/#/people');
  await expect(page.getByRole('heading', { name: 'Сотрудники' })).toBeVisible();
  await expect(warning).toContainText('Некому принимать работу: Диспетчерская, Аварийная.');
});

test('ответственный: назначить бессрочно, прекратить, утвердить порядок — всё с основанием', async ({ page }) => {
  const m = await open(page, 'org');
  await page.getByRole('button', { name: 'ЖЭУ № 1' }).click();
  await card(page).getByLabel('Добавить в список').selectOption({ label: 'Петров А. С.' });
  await card(page).getByRole('button', { name: 'Петров А. С.: выше' }).click();
  await expect(card(page).getByRole('button', { name: 'Утвердить список' })).toBeDisabled();
  await card(page).getByLabel('Основание').first().fill('Приказ 8');
  await card(page).getByRole('button', { name: 'Утвердить список' }).click();
  await expect.poll(() => m.calls.find((c) => c.path === 'order')?.body).toEqual({ personIds: ['p1', 'p2'], reason: 'Приказ 8' });
  const form = card(page).getByRole('group', { name: 'Назначить' });
  await form.getByLabel('Кто').selectOption({ label: 'Петров А. С.' });
  await form.getByLabel('Основание').fill('Приказ 10');
  await form.getByRole('button', { name: 'Назначить' }).click();
  await expect.poll(() => m.calls.find((c) => c.path === 'create')?.body).toEqual({ personId: 'p1', kind: 'deputy', reason: 'Приказ 10' });
  await form.getByRole('radio', { name: 'Приёмка работ мастеру' }).click();
  await expect(form.getByText('В службе нет мастера')).toBeVisible();
  await card(page).getByRole('button', { name: 'Прекратить: Петров А. С.' }).click();
  await card(page).getByLabel('Основание').first().fill('Приказ 9');
  await card(page).getByRole('button', { name: 'Прекратить', exact: true }).click();
  await expect.poll(() => m.calls.find((x) => x.path === 'end')?.body).toEqual({ reason: 'Приказ 9' });
});

test('начальник: только из утверждённого списка и только на срок; бессрочное не прекращает', async ({ page }) => {
  const m = await open(page, 'service');
  await page.getByRole('button', { name: 'ЖЭУ № 1' }).click();
  await expect(card(page).getByRole('button', { name: /Прекратить/ })).toHaveCount(1);
  await expect(card(page).getByLabel('Добавить в список')).toHaveCount(0);
  const form = card(page).getByRole('group', { name: 'Назначить' });
  await expect(form.getByRole('radio')).toHaveCount(0);
  await expect(form.getByLabel('Кто').locator('option')).toHaveText(['Выберите', 'Хасанов Т. М.']);
  await form.getByLabel('Кто').selectOption({ label: 'Хасанов Т. М.' });
  await form.getByLabel('Основание').fill('Отпуск');
  await expect(form.getByRole('button', { name: 'Назначить' })).toBeDisabled();
  await form.getByLabel('По (включительно)').fill('2099-01-10');
  await form.getByRole('button', { name: 'Назначить' }).click();
  const body = await expect.poll(() => m.calls.find((c) => c.path === 'create')?.body).toMatchObject({ personId: 'p2', kind: 'deputy', endsAt: '2099-01-10T19:00:00.000Z' }).then(() => m.calls.find((c) => c.path === 'create')!.body as object);
  expect(body).not.toHaveProperty('startsAt');
  await page.getByRole('row', { name: /Аварийная/ }).click();
  await expect(card(page).getByRole('group', { name: 'Назначить' })).toHaveCount(0);
});
