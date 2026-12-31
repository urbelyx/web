import { expect, test } from '@playwright/test';
import { mockAdmin } from './mockAdmin';

// Выдуманные данные.
const CARD = {
  id: 'a1', number: '900001', houseId: 'h1', address: 'ул. Учебная, 1', premise: '7', active: true, entrance: '2', floor: '3',
  serviceName: 'ЖЭУ № 1', payerName: 'Тестов Т. Т.', payerDeceased: false, phones: [{ number: '79000000001', kind: 'mobile', actualizedOn: null }],
  debt: { period: '2026-11', amount: 1520.4, months: 2, powerOffSince: null },
  receipt: { period: '2026-11', openingBalance: 100, charged: 2100.5, paid: 1500, toPay: 700.5, closingBalance: 700.5 },
  payments: [{ paidOn: '2026-11-05', amount: 1500, period: '2026-11', channel: 'Банк' }],
  meters: [{ id: 'm1', service: 'Х/вода', serialNumber: 'X1', verifiedOn: null, nextVerificationOn: '2026-01-01', overdue: true, tariffs: 1, lastReading: { readOn: '2026-11-20', value: '125.25' } }],
  tasks: [{ id: 't1', number: 12, title: 'Течь', status: 'closed', createdAt: '2026-11-01T05:00:00Z' }], botLink: 'pending', dataAt: '2026-12-21T02:00:00Z',
};
const LINK = { id: 'l1', status: 'pending', method: null, reason: 'phone_mismatch', accountId: 'a1', accountNumber: '900001', address: 'ул. Учебная, 1', premise: '7', residentName: 'Житель', createdAt: '2026-12-21T05:00:00Z', decidedAt: null };

test('жители: поиск, карточка, дом, привязка из бота', async ({ page }) => {
  const m = await mockAdmin(page, ['self.view', 'accounts.view', 'accounts.confirm']);
  await page.route(/\/api\/(accounts|houses\/h1\/(card|standing)|account-links)/, (route) => {
    const u = new URL(route.request().url());
    const path = u.pathname.replace(/^\/api/, '');
    m.calls.push({ method: route.request().method(), path: path + u.search, body: null });
    if (path === '/accounts') return route.fulfill({ json: { total: 1, items: [{ id: 'a1', number: '900001', houseId: 'h1', address: 'ул. Учебная, 1', premise: '7', active: true }] } });
    if (path === '/accounts/a1') return route.fulfill({ json: CARD });
    if (path === '/houses/h1/card') return route.fulfill({ json: { id: 'h1', address: 'ул. Учебная, 1', serviceName: 'ЖЭУ № 1', floors: 5, entrances: 4, builtYear: 1980, accounts: 80, debtors: { accounts: 6, amount: 45000 }, metersOverdue: 3, openTasks: 1, tasks: [] } });
    if (path === '/houses/h1/standing') return route.fulfill({ json: { kind: 'own', source: 'records', serviceId: 's1', partner: null, serving: [], history: [], records: [{ address: 'Район 1, ул. Учебная, д.1', role: 'own', live: true, partner: null }, { address: 'Район 6, ул. Учебная, д.1', role: 'other', live: true, partner: null }] } });
    if (path === '/account-links') return route.fulfill({ json: { total: 1, items: [LINK] } });
    return route.fulfill({ json: { ...LINK, status: 'confirmed', method: 'staff' } });
  });
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.goto('/#/accounts');
  await page.getByLabel('Найти лицевой счёт').fill('900001');
  await page.getByText('ул. Учебная, 1, кв. 7').click();
  await expect(page.getByText('Тестов Т. Т.')).toBeVisible();
  await expect(page.getByText(/к оплате 700,50/)).toBeVisible();
  await expect(page.getByText(/поверка просрочена/)).toBeVisible();
  await page.screenshot({ path: 'test-results/accounts-card.png' });
  await page.getByRole('button', { name: 'Карточка дома' }).click();
  await expect(page.getByText('Лицевых счетов')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Записи СТЭК' })).toContainText('Район 6, ул. Учебная, д.1организации нет в справочнике');
  await page.getByRole('tab', { name: 'Привязки из бота' }).click();
  await expect(page.getByText('телефон не совпал')).toBeVisible();
  await page.getByRole('button', { name: 'Подтвердить' }).click();
  await expect.poll(() => m.calls.some((c) => c.method === 'POST' && c.path === '/account-links/l1/confirm')).toBe(true);
  await page.screenshot({ path: 'test-results/accounts-links.png' });
});

test('без прав на деньги жителей: «есть» и месяцы, ни одной суммы', async ({ page }) => {
  await mockAdmin(page, ['self.view', 'accounts.view']);
  const card = { ...CARD, debt: { ...CARD.debt, amount: null, months: 3 }, receipt: null, payments: [], hidden: ['debt', 'charges', 'payments', 'receipts'] };
  await page.route(/\/api\/(accounts|houses\/h1\/(card|standing))/, (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, '');
    if (path === '/accounts') return route.fulfill({ json: { total: 1, items: [{ id: 'a1', number: '900001', houseId: 'h1', address: 'ул. Учебная, 1', premise: '7', active: true }] } });
    if (path === '/accounts/a1') return route.fulfill({ json: card });
    if (path === '/houses/h1/standing') return route.fulfill({ json: { kind: 'own', source: 'records', serviceId: 's1', partner: null, serving: [], history: [], records: [] } });
    return route.fulfill({ json: { id: 'h1', address: 'ул. Учебная, 1', serviceName: 'ЖЭУ № 1', floors: 5, entrances: 4, builtYear: 1980, accounts: 80, debtors: { accounts: 6, amount: null }, metersOverdue: 3, openTasks: 0, tasks: [] } });
  });
  await page.goto('/#/accounts');
  await page.getByLabel('Найти лицевой счёт').fill('900001');
  await page.getByText('ул. Учебная, 1, кв. 7').click();
  await expect(page.getByText('есть, не оплачено мес.: 3')).toBeVisible();
  await expect(page.getByText('+79000000001').or(page.getByText('79000000001'))).toBeVisible();
  await expect(page.getByText('₽')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Оплаты' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Карточка дома' }).click();
  await expect(page.getByText('6 сч.')).toBeVisible();
  await expect(page.getByText('₽')).toHaveCount(0);
});

test('сумма скрыта, просрочки нет: панель не утверждает, что долга нет', async ({ page }) => {
  await mockAdmin(page, ['self.view', 'accounts.view']);
  await page.route(/\/api\/accounts/, (route) => {
    const one = new URL(route.request().url()).pathname.endsWith('/a1');
    return route.fulfill({ json: one ? { ...CARD, debt: null, receipt: null, payments: [], hidden: ['debt', 'charges', 'payments', 'receipts'] }
      : { total: 1, items: [{ id: 'a1', number: '900001', houseId: 'h1', address: 'ул. Учебная, 1', premise: '7', active: true }] } });
  });
  await page.goto('/#/accounts');
  await page.getByLabel('Найти лицевой счёт').fill('900001');
  await page.getByText('ул. Учебная, 1, кв. 7').click();
  await expect(page.getByText('просроченных месяцев нет')).toBeVisible();
});
