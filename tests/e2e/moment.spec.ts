import { expect, test, type Page } from '@playwright/test';
import { mockCore } from './mock';
import { mockSignals, signal, type FakeSignal } from './mockSignals';

// Экран сдвинулся сам, пока человек нажимал: нажатие в другую кнопку не попадает. Данные выдуманные.
const HEARD = 'В тексте названа опасность, заявку так не закрыть. Слова об опасности сохранены в заявке, сигнал об аварии отправлен';

async function card(page: Page, id: string) {
  await page.goto('/');
  await page.getByRole('tab', { name: /^Все/ }).click();
  await page.locator(`tr[data-id="${id}"]`).click();
  return page.getByLabel('Карточка заявки');
}

test('сигнал пришёл в открытую карточку: нажатие в ту же секунду его не принимает, потом кнопка работает', async ({ page }) => {
  await mockCore(page);
  const list: FakeSignal[] = [];
  const calls = await mockSignals(page, list);
  const c = await card(page, 't1');
  await expect(c.getByRole('button', { name: 'Принять сигнал' })).toHaveCount(0);
  list.push(signal('s1', { taskId: 't1' }));
  const accept = c.getByRole('button', { name: 'Принять сигнал' });
  await accept.waitFor({ timeout: 22_000 });
  const b = (await accept.boundingBox())!;
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  expect(calls).toEqual([]);
  await accept.click();
  await expect.poll(() => calls.map((x) => x.path)).toEqual(['s1/accept']);
});

test('заявка стала аварийной и ушла вверх списка: нажатие не открывает соседнюю, потом список работает', async ({ page }) => {
  const m = await mockCore(page);
  await card(page, 't1');
  const order = () => page.locator('tr[data-id]').evaluateAll((r) => r.map((x) => (x as HTMLElement).dataset.id!));
  const before = await order();
  const last = before.at(-1)!;
  const aim = page.locator(`tr[data-id="${before.at(-2)}"]`);
  await aim.scrollIntoViewIfNeeded();
  const b = (await aim.boundingBox())!;
  Object.assign(m.tasks.find((x) => x.id === last)!, { emergency: true, hazard: 'gas', status: 'new', receivedAt: new Date().toISOString() });
  await expect.poll(async () => (await order()).indexOf(last), { timeout: 25_000, intervals: [50] }).toBeLessThan(before.length - 2);
  await page.mouse.click(b.x + 200, b.y + b.height / 2);
  await expect(page.locator('tr.on')).toHaveAttribute('data-id', 't1');
  await aim.click();
  await expect(page.locator('tr.on')).toHaveAttribute('data-id', before.at(-2)!);
});

test('в списке сигналов новый встал на место прежнего: нажатие его не принимает', async ({ page }) => {
  await mockCore(page);
  const list = [signal('s1', { taskNumber: 1401, openedAt: new Date(Date.now() - 60_000).toISOString() })];
  const calls = await mockSignals(page, list);
  await page.goto('/');
  await page.getByRole('link', { name: /^Сигналы/ }).or(page.getByRole('button', { name: /^Сигналы/ })).first().click();
  const accept = page.getByRole('table', { name: 'Мне' }).getByRole('button', { name: 'Принять сигнал' });
  await expect(accept).toHaveCount(1);
  const b = (await accept.boundingBox())!;
  list.push(signal('s2', { taskNumber: 1402, openedAt: new Date(Date.now() - 600_000).toISOString() }));
  await accept.nth(1).waitFor({ timeout: 15_000 });
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
  expect(calls).toEqual([]);
});

test('«Без выезда» с опасностью: отказ, людей зовут, объяснение остаётся после обновления карточки', async ({ page }) => {
  const m = await mockCore(page);
  await page.route('**/api/tasks/t1/resolve', (r) => {
    const t = m.tasks.find((x) => x.id === 't1')!;
    Object.assign(t, { emergency: true, hazard: 'gas', version: t.version + 1 });
    return r.fulfill({ status: 409, json: { code: 'emergency_active', message: HEARD, dangerHeard: true, requestId: 'r' } });
  });
  const c = await card(page, 't1');
  await c.getByRole('button', { name: 'Без выезда' }).click();
  await c.getByLabel('Что ответили жителю').fill('Пахнет газом на кухне');
  await c.getByRole('button', { name: 'Закрыть', exact: true }).last().click();
  await expect(c.getByRole('alert').filter({ hasText: 'сигнал об аварии отправлен' })).toBeVisible();
  await expect(c.getByLabel('Что ответили жителю')).toHaveCount(0);
  await expect(c.getByText('только что изменил другой сотрудник')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/shots/told.png' });
  await c.getByRole('button', { name: 'Понятно' }).click();
  await expect(c.locator('.note.told')).toHaveCount(0);
});
