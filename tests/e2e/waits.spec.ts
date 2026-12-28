import { expect, test, type Page } from '@playwright/test';
import { mockCore, type Mock } from './mock';

// Мастер откладывает заявку с причиной и днём возврата, меняет день и продолжает.
const card = (page: Page) => page.getByLabel('Карточка заявки');
const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
const short = (n: number) => day(n).split('-').slice(1).reverse().join('.');

async function enter(page: Page, scope = 'service'): Promise<Mock> {
  const m = await mockCore(page);
  m.tasks = m.tasks.filter((t) => ['t5', 't6', 't10', 't11'].includes(t.id)).map((t) => ({ ...t, serviceId: 's1' }));
  await page.route('**/api/me', (r) => r.fulfill({ json: { userId: 'u', orgId: 'o', name: 'Проверка', roles: ['master'],
    grants: ['tasks.view', 'tasks.assign', 'people.view', 'services.view'].map((permission) => ({ permission, scope, ...(scope === 'service' && { serviceIds: ['s1'] }) })), memberships: [{ serviceId: 's1', serviceName: 'ЖЭУ № 1', position: 'master' }] } }));
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/');
  await page.getByRole('tab', { name: /^Все/ }).click();
  await page.locator('tr[data-id="t5"]').click();
  return m;
}
const sent = (m: Mock) => m.calls.filter((c) => c.path === '/tasks/t5/wait');

test('отложить, найти среди ждущих, изменить день, продолжить', async ({ page }) => {
  const m = await enter(page);
  await expect(page.getByRole('button', { name: /^Ждут/ })).toHaveCount(0);
  await card(page).getByRole('button', { name: 'Отложить' }).click();
  await expect(card(page).getByRole('button', { name: 'Отложить' })).toBeDisabled();
  await card(page).getByLabel('Нужен материал').check();
  await card(page).getByLabel('Вернуться к заявке').fill(day(3));
  await card(page).getByLabel('Пояснение').fill('насос');
  await page.screenshot({ path: 'test-results/shots/otlozhit-1366.png' });
  await card(page).getByRole('button', { name: 'Отложить' }).click();
  await expect.poll(() => sent(m)[0]?.body).toEqual({ reason: 'material', until: day(3), note: 'насос', expectedVersion: 1 });
  expect(sent(m)[0]?.key).toBeTruthy();
  await expect(page.locator('tr[data-id="t5"]')).toContainText(`ждёт материал до ${short(3)}`);
  await expect(page.locator('tr[data-id="t5"] .t-late')).toBeVisible();
  await page.getByRole('button', { name: /^Ждут/ }).click();
  await expect(page.locator('tbody tr[data-id]')).toHaveCount(1);
  await page.locator('tr[data-id="t5"]').click();
  await expect(card(page).getByText('насос')).toBeVisible();
  await page.screenshot({ path: 'test-results/shots/zhdut-1366.png' });
  await card(page).getByRole('button', { name: 'Изменить день' }).click();
  await expect(card(page).getByLabel('Нужен материал')).toBeChecked();
  await card(page).getByLabel('Вернуться к заявке').fill(day(5));
  await card(page).getByRole('button', { name: 'Сохранить' }).click();
  await expect.poll(() => sent(m)[1]?.body).toMatchObject({ until: day(5), expectedVersion: 2 });
  await page.getByRole('button', { name: /^Ждут/ }).click();
  await card(page).getByRole('button', { name: 'Продолжить' }).click();
  await expect(card(page).getByRole('button', { name: 'Отложить' })).toBeVisible();
  await expect(card(page).getByRole('button', { name: 'Продолжить' })).toHaveCount(0);
});

test('в пояснении названа опасность: сказано, что заявка не отложена', async ({ page }) => {
  await enter(page);
  await card(page).getByRole('button', { name: 'Отложить' }).click();
  await card(page).getByLabel('Не успели').check();
  await card(page).getByLabel('Вернуться к заявке').fill(day(1));
  await card(page).getByLabel('Пояснение').fill('пахнет газом');
  await card(page).getByRole('button', { name: 'Отложить' }).click();
  await expect(page.getByText('Не отложено: в пояснении названа опасность')).toBeVisible();
});

test('мастер не выберет день дальше 30 суток, подсказка обещает молчание только двух напоминаний', async ({ page }) => {
  await enter(page);
  await card(page).getByRole('button', { name: 'Отложить' }).click();
  await card(page).getByLabel('Нужен материал').check();
  const when = card(page).getByLabel('Вернуться к заявке');
  await expect(when).toHaveAttribute('max', day(30));
  await when.fill(day(31));
  await expect(card(page).getByText('Дольше 30 дней откладывает только начальник службы')).toBeVisible();
  await expect(card(page).getByRole('button', { name: 'Отложить' })).toBeDisabled();
  await when.fill(day(30));
  await expect(card(page).getByText('не напоминаем, что заявку не взяли или просрочили. Об опасности позовём сразу')).toBeVisible();
  await expect(card(page).getByRole('button', { name: 'Отложить' })).toBeEnabled();
});

test('диспетчер не откладывает', async ({ page }) => {
  await enter(page, 'org');
  await expect(card(page).getByRole('button', { name: 'Отдать другому' })).toBeVisible();
  await expect(card(page).getByRole('button', { name: 'Отложить' })).toHaveCount(0);
});
