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
