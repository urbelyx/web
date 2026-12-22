import { expect, test } from '@playwright/test';
import { mockAdmin } from './mockAdmin';
import { mockCore } from './mock';

declare const Buffer: { from(s: string, enc: string): Uint8Array };
declare const process: { env: Record<string, string | undefined> };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const at = (m: number) => new Date(Date.now() + m * 60000).toISOString();

test('житель написал: вкладка, пометка, переписка с фото и оценкой, «Прочитано»', async ({ page }) => {
  const m = await mockCore(page);
  const x = Object.assign(m.tasks.find((t) => t.id === 't6')!, { source: { kind: 'messenger', externalId: null }, residentWaiting: true });
  await page.route('**/api/tasks/t6/resident-messages**', (route) => route.fulfill({ json: { number: 6, waiting: true, rating: { score: 2, comment: 'Опять засор', createdAt: at(-1) }, items: [
    { id: 'm1', from: 'staff', kind: 'message', text: 'Когда вы дома?', authorName: 'Иванова Елена', photos: [], createdAt: at(-20) },
    { id: 'm2', from: 'resident', kind: 'message', text: 'После шести.\nКод домофона 34', authorName: null, photos: [{ id: 'f1', sizeBytes: 68, width: 1, height: 1 }], createdAt: at(-10) },
    { id: 'm3', from: 'resident', kind: 'call_request', text: null, authorName: null, photos: [], createdAt: at(-5) }] } }));
  await page.route('**/api/tasks/t6/resident-messages/photos/**', (route) => route.fulfill({ body: PNG as never, contentType: 'image/png' }));
  await page.route('**/api/tasks/t6/resident-messages/read', (route) => { Object.assign(x, { residentWaiting: false }); return route.fulfill({ status: 204 }); });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Житель написал/ }).click();
  await expect(page.locator('tr[data-id]')).toHaveCount(1);
  await page.locator('tr[data-id="t6"]').click();
  const card = page.getByLabel('Карточка заявки');
  await expect(card).toContainText('Код домофона 34');
  await expect(card).toContainText('Просит связаться с ним');
  await expect(card).toContainText('Оценка жителя: 2 из 5');
  await card.getByRole('button', { name: 'Открыть фото 1' }).click();
  await expect(page.getByRole('dialog', { name: 'Фото к заявке' })).toContainText('Житель');
  await page.keyboard.press('Escape');
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/talk.png` });
  await card.getByRole('button', { name: 'Прочитано' }).click();
  await expect(card.getByText('Житель ждёт ответа')).toHaveCount(0);
});

test('заявка не из MAX: переписка не запрашивается, вкладки «Житель написал» нет', async ({ page }) => {
  const m = await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.locator('tr[data-id="t3"]').click();
  await expect(page.getByRole('heading', { name: 'История' })).toBeVisible();
  await expect(page.getByRole('tab', { name: /Житель написал/ })).toHaveCount(0);
  expect(m.calls.some((c) => c.path.startsWith('/tasks/') && c.path.includes('resident-messages'))).toBe(false);
});

test('часы приёма бота: график, нерабочая дата, сохранение', async ({ page }) => {
  await mockAdmin(page, ['self.view', 'settings.manage']);
  const day = { open: true, from: '08:00', to: '17:30' };
  const off = { ...day, open: false };
  const s = { botHours: { mode: 'always', timezone: 'Asia/Yekaterinburg', week: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: off, sun: off }, closedDates: [], openDates: [] } };
  let sent: typeof s | null = null;
  await page.route('**/api/settings', (route) => {
    if (route.request().method() === 'PATCH') { sent = route.request().postDataJSON(); Object.assign(s, sent); }
    return route.fulfill({ json: s });
  });
  await page.setViewportSize({ width: 1366, height: 1100 });
  await page.goto('/#/settings');
  await expect(page.getByRole('radio', { name: 'Круглосуточно' })).toBeChecked();
  await expect(page.getByRole('button', { name: 'Сохранить' })).toHaveCount(0);
  await page.getByRole('radio', { name: 'По графику' }).click();
  await page.getByLabel('Пятница, до').fill('16:00');
  await page.getByLabel('Нерабочие даты').fill('2027-01-01');
  await page.getByRole('button', { name: 'Добавить' }).first().click();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/hours.png`, fullPage: true });
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect.poll(() => sent?.botHours).toMatchObject({ mode: 'schedule', week: { fri: { to: '16:00' } }, closedDates: ['2027-01-01'] });
  await expect(page.getByText('Часы приёма сохранены')).toBeVisible();
});
