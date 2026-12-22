import { expect, test } from '@playwright/test';
import { mockAdmin } from './mockAdmin';

const SUM = (minMonths: number) => ({ period: '2026-12', readAt: '2026-12-20T02:00:00Z', minMonths,
  debtors: { accounts: minMonths === 2 ? 120 : 60, amount: 1234567.4 }, allDebt: { accounts: 400, amount: 2000000 }, overpaid: { accounts: 50, amount: 30000 },
  byMonths: [{ fromMonths: 0, toMonths: 0, accounts: 200, amount: 300000 }, { fromMonths: 12, toMonths: null, accounts: 10, amount: 500000 }],
  byService: [{ serviceId: 's1', serviceName: 'ЖЭУ № 1', houses: 3, accounts: 40, amount: 600000 }, { serviceId: null, serviceName: null, houses: 1, accounts: 2, amount: 1000 }],
  withoutHouse: { accounts: 0, amount: 0 } });

test('должники: сводка, дома, квартиры дома; отбор по месяцам уходит в ядро', async ({ page }) => {
  const m = await mockAdmin(page, ['self.view', 'debts.view', 'services.view']);
  await page.route(/\/api\/debts\//, (route) => {
    const u = new URL(route.request().url());
    m.calls.push({ method: 'GET', path: u.pathname.replace(/^\/api/, '') + u.search, body: null });
    const min = Number(u.searchParams.get('minMonths'));
    if (u.pathname.endsWith('/summary')) return route.fulfill({ json: SUM(min) });
    if (u.pathname.endsWith('/houses')) return route.fulfill({ json: { period: '2026-12', total: 1, items: [{ houseId: 'h1', address: 'ул. Учебная, 1', serviceId: 's1', serviceName: 'ЖЭУ № 1', debtors: 5, amount: 45000, maxMonths: 14, longDebtors: 2 }] } });
    return route.fulfill({ json: { period: '2026-12', total: 1, items: [{ houseId: 'h1', address: 'ул. Учебная, 1', premise: 'кв. 7', serviceName: 'ЖЭУ № 1', amount: 15000, months: 5, powerOffSince: '2026-11-02' }] } });
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/debts');
  await expect(page.getByText('120 счетов')).toBeVisible();
  await expect(page.getByText(/1\s234\s567 ₽/)).toBeVisible();
  await expect(page.getByText('12 месяцев и больше')).toBeVisible();
  await page.getByText('ул. Учебная, 1').click();
  await expect(page.getByRole('tab', { name: 'Квартиры' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText('кв. 7')).toBeVisible();
  expect(m.calls.some((c) => c.path.startsWith('/debts/premises') && c.path.includes('houseId=h1'))).toBe(true);
  await page.getByLabel(/Должник — не платит от/).selectOption('6');
  await expect(page.getByText('60 счетов')).toBeVisible();
});

test('должники: новые за неделю и свет отключён уходят в ядро отборами; подъезд и этаж по нажатию', async ({ page }) => {
  const m = await mockAdmin(page, ['self.view', 'debts.view', 'services.view']);
  await page.route(/\/api\/debts\//, (route) => {
    const u = new URL(route.request().url());
    m.calls.push({ method: 'GET', path: u.pathname.replace(/^\/api/, '') + u.search, body: null });
    if (u.pathname.endsWith('/summary')) return route.fulfill({ json: SUM(2) });
    if (u.pathname.endsWith('/houses')) return route.fulfill({ json: { period: '2026-12', total: 0, items: [] } });
    if (u.pathname.endsWith('/pd1')) return route.fulfill({ json: { id: 'pd1', houseId: 'h1', address: 'ул. Учебная, 1', premise: '7', serviceName: 'ЖЭУ № 1', amount: 0, months: 0, powerOffSince: '2026-11-02', firstSeenAt: '2026-12-18T02:00:00Z', entrance: '2', floor: '3', period: '2026-12' } });
    return route.fulfill({ json: { period: '2026-12', total: 1, items: [{ id: 'pd1', houseId: 'h1', address: 'ул. Учебная, 1', premise: '7', serviceName: 'ЖЭУ № 1', amount: 0, months: 0, powerOffSince: '2026-11-02', firstSeenAt: '2026-12-18T02:00:00Z' }] } });
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/debts');
  await page.getByRole('tab', { name: 'Новые за неделю' }).click();
  await expect.poll(() => m.calls.some((c) => c.path.startsWith('/debts/premises?') && c.path.includes('newDays=7') && c.path.includes('sort=seen'))).toBe(true);
  await expect(page.getByRole('cell', { name: '18.12.2026' })).toBeVisible();
  await page.getByRole('tab', { name: 'Свет отключён' }).click();
  await expect.poll(() => m.calls.some((c) => c.path.startsWith('/debts/premises?') && c.path.includes('power=off'))).toBe(true);
  await page.getByText('ул. Учебная, 1, кв. 7').click();
  await expect(page.getByText('подъезд 2 · этаж 3 · долг на 12.2026')).toBeVisible();
});
