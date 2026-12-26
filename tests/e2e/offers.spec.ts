import { expect, test } from '@playwright/test';
import { mockCore } from './mock';
import { mockAdmin } from './mockAdmin';

// Распределение заявок: что видит диспетчер и что настраивает администратор. Данные выдуманные.
const iso = (m: number) => new Date(Date.now() + m * 60000).toISOString();
const base = { orgId: 'o', number: 1401, version: 1, workTypeId: 'w1', title: 'Нет горячей воды', serviceId: 's1', status: 'new', dueAt: iso(400), description: null,
  source: { kind: 'call', externalId: null }, address: { text: 'ул. Учебная, 5', houseId: 'h1', premise: 'кв. 3', entrance: null }, applicantPhone: null, assigneeId: null,
  needsAttention: false, attentionReason: null, quiet: false, escalationLevel: 0, escalatedAt: null, receivedAt: iso(-9), createdAt: iso(-9), emergencyGroup: null, emergency: false, complexity: 2, complexityManual: false };
const OFFERED = { ...base, id: 'o1', dispatch: { state: 'offering', waitingUntil: null, reason: null, pending: 1 } };
const WAITING = { ...base, id: 'o2', number: 1402, address: { ...base.address, text: 'ул. Учебная, 6' }, dispatch: { state: 'waiting_shift', waitingUntil: iso(180), reason: null, pending: 0 } };

test('диспетчер видит, кому предложено, кто отказался и что ждёт смены; правит сложность', async ({ page }) => {
  await mockCore(page);
  const puts: unknown[] = [];
  await page.route(/\/api\/tasks\?/, (r) => r.fulfill({ json: { items: new URL(r.request().url()).searchParams.getAll('status').includes('new') ? [OFFERED, WAITING] : [], total: 2 } }));
  await page.route(/\/api\/tasks\/o1\/offers$/, (r) => r.fulfill({ json: { items: [
    { personId: 'p1', personName: 'Петров А. С.', status: 'declined', offeredAt: iso(-4), expiresAt: iso(6), answeredAt: iso(-2), reason: 'no_parts', comment: 'нет муфты' },
    { personId: 'p2', personName: 'Хасанов Т. М.', status: 'offered', offeredAt: iso(-2), expiresAt: iso(8), answeredAt: null, reason: null, comment: null }] } }));
  await page.route(/\/api\/tasks\/o1\/complexity$/, (r) => { puts.push(r.request().postDataJSON()); return r.fulfill({ json: { ...OFFERED, complexity: 3, complexityManual: true } }); });
  await page.setViewportSize({ width: 1700, height: 1000 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Не назначены/ }).or(page.getByRole('button', { name: /Не назначены/ })).first().click();
  await expect(page.locator('tr', { hasText: 'Учебная, 6' })).toContainText('Ожидает начала смены');
  await page.locator('tr', { hasText: 'Учебная, 5' }).click();
  const box = page.getByLabel('Подбор исполнителя');
  await expect(box).toContainText('Предложена: 1 сотруднику');
  await expect(box).toContainText('отказался: нет материалов или инструмента (нет муфты)');
  await expect(page.getByRole('button', { name: 'Отдать исполнителю' })).toBeVisible();
  await page.screenshot({ path: 'test-results/offers-card.png' });
  await page.getByLabel('Сложность заявки').selectOption('3');
  await expect.poll(() => puts).toEqual([{ complexity: 3 }]);
});

test('администратор: специальности и сложность работ, правила службы, предупреждение у включения', async ({ page }) => {
  const m = await mockAdmin(page, ['self.view', 'people.view', 'services.view', 'settings.manage']);
  await page.route('**/api/people/specialties', (r) => r.fulfill({ json: { items: [{ code: 'plumber', title: 'Сантехник' }, { code: 'electrician', title: 'Электрик' }] } }));
  await page.route('**/api/settings', (r) => r.fulfill({ json: { taskOffers: true } }));
  await page.setViewportSize({ width: 1700, height: 1000 });
  await page.goto('/#/services');
  await expect(page.getByText('не указано, распределяет человек')).toBeVisible();
  await page.getByRole('button', { name: 'Изменить' }).click();
  await page.getByLabel('Сантехник').check();
  await page.getByLabel('Сложность', { exact: true }).selectOption('3');
  await page.screenshot({ path: 'test-results/offers-services.png', fullPage: true });
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect.poll(() => m.calls.find((c) => c.method === 'PATCH' && c.path === '/work-types/w1')?.body).toMatchObject({ specialties: ['plumber'], universal: false, complexity: 3 });
  await expect(page.getByRole('button', { name: 'Сохранить' })).toHaveCount(0);
  await page.getByLabel('Как доходит заявка').nth(1).selectOption({ label: 'Предложить дежурным' });
  await page.getByRole('button', { name: 'Сохранить' }).click();
  const rules = page.getByLabel('Предложение заявок: ЖЭУ № 1');
  await expect(page.getByRole('button', { name: 'Сохранить' })).toHaveCount(0);
  await rules.getByLabel(/Сообщить руководителю/).fill('4');
  await expect(rules.getByRole('alert')).toContainText('позже, чем предлагаем остальным');
  await rules.getByLabel(/Сообщить руководителю/).fill('15');
  await page.screenshot({ path: 'test-results/offers-rules.png', fullPage: true });
  await rules.getByRole('button', { name: 'Сохранить' }).click();
  await expect.poll(() => m.calls.filter((c) => c.path === '/services/s1').at(-1)?.body).toMatchObject({ offers: { count: 2, alertMinutes: 15 } });
});

test('включение предложения предупреждает о проверке уведомлений', async ({ page }) => {
  await mockAdmin(page, ['self.view', 'settings.manage']);
  await page.route('**/api/settings', (r) => r.fulfill({ json: { taskOffers: false } }));
  await page.goto('/#/settings');
  const flag = page.locator('.flag', { hasText: 'Предложение заявок исполнителям' });
  await expect(flag).toContainText('Выключено');
  await flag.getByRole('button', { name: 'Включить…' }).click();
  await expect(flag).toContainText('Включайте только после того, как уведомления проверены на настоящих телефонах');
});
