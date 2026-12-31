import { expect, test } from '@playwright/test';
import { mockCore } from './mock';
import { mockAdmin } from './mockAdmin';

const FW = { kind: 'cutoff', action: 'Отключить электроэнергию', debt: 15000, months: 5, powerOffSince: null, noticeDeliveredOn: '2026-11-01', noticeMethod: 'hand', allowedFrom: '2026-11-21',
  requires: { meterReading: true, sealNumber: true }, outcomes: [{ code: 'done', label: 'Отключено' }, { code: 'no_access', label: 'Нет доступа к щиту' }],
  result: { outcome: 'done', meterReading: '12345', sealNumber: 'А-77', at: '2026-12-19T09:00:00Z' }, enteredAt: null };

test('свет должникам: выдать задачу с датой уведомления, отметить «внесено в СТЭК»', async ({ page }) => {
  const m = await mockAdmin(page, ['self.view', 'power.manage', 'services.view']);
  await page.route(/\/api\/power\//, (route) => {
    const r = route.request();
    const u = new URL(r.url());
    m.calls.push({ method: r.method(), path: u.pathname.replace(/^\/api/, ''), body: r.postDataJSON?.() ?? null });
    if (u.pathname.endsWith('/candidates')) return route.fulfill({ json: { kind: u.searchParams.get('kind'), total: 1, items: [{ accountId: 'a1', houseId: 'h1', address: 'ул. Учебная, 1', premise: 'кв. 7', serviceName: 'ЖЭУ № 1', amount: 15000, months: 5, powerOffSince: null, openTaskNumber: null }] } });
    if (u.pathname.endsWith('/entered')) return route.fulfill({ json: { taskId: 't9', number: 90, status: 'done', address: 'ул. Учебная, 1', serviceName: 'ЖЭУ № 1', assigneeName: null, createdAt: '2026-12-18T00:00:00Z', fieldWork: { ...FW, enteredAt: '2026-12-20T00:00:00Z' } } });
    if (r.method() === 'POST') return route.fulfill({ status: 201, json: { id: 't9', number: 90 } });
    return route.fulfill({ json: { total: 1, items: [{ taskId: 't9', number: 90, status: 'done', address: 'ул. Учебная, 1', serviceName: 'ЖЭУ № 1', assigneeName: 'Петров А. С.', createdAt: '2026-12-18T00:00:00Z', fieldWork: FW }] } });
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/power');
  await page.getByRole('button', { name: 'Выдать заявку…' }).click();
  await expect(page.getByRole('button', { name: 'Выдать', exact: true })).toBeDisabled();
  await page.getByLabel('Когда вручили уведомление').fill('2026-12-01');
  await expect(page.getByText('Отключать можно с 21.12.2026')).toBeVisible();
  await page.getByRole('button', { name: 'Выдать', exact: true }).click();
  await expect.poll(() => m.calls.find((c) => c.method === 'POST' && c.path === '/power/jobs')?.body).toEqual({ kind: 'cutoff', accountId: 'a1', noticeDeliveredOn: '2026-12-01', noticeMethod: 'hand' });
  await expect(page.getByText(/Заявка №90 отдана/)).toBeVisible();
  await page.getByRole('tab', { name: 'Внести в СТЭК' }).click();
  await expect(page.getByText('показания 12345')).toBeVisible();
  await page.getByRole('button', { name: 'Внесено в СТЭК' }).click();
  await expect.poll(() => m.calls.some((c) => c.path === '/power/jobs/t9/entered')).toBe(true);
});

for (const [who, debt] of [['директор: сумма долга строкой в карточке', 5400], ['остальные: суммы нет', null]] as const) {
  test(`заявка на отключение, ${who}`, async ({ page }) => {
    const m = await mockCore(page);
    Object.assign(m.tasks.find((x) => x.id === 't4')!, { description: 'Есть долг, месяцев: 4.', fieldWork: { ...FW, debt, months: 4, result: null } });
    await page.goto('/#/tasks/t4');
    const card = page.getByRole('complementary', { name: 'Карточка заявки' });
    await expect(card).toContainText('Есть долг, месяцев: 4.');
    if (debt) await expect(card).toContainText(/Долг при выдаче5\s400,00\s₽, месяцев: 4/);
    else await expect(card).not.toContainText('₽');
  });
}
