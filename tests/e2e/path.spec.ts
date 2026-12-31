import { expect, test, type Page } from '@playwright/test';
import { mockCore, type Mock } from './mock';

// Места, где человек застревал, когда путь заявки прошли руками под каждой ролью (31.12).
const card = (page: Page) => page.getByLabel('Карточка заявки');
type T = Mock['tasks'][number];

async function enter(page: Page, permissions: string[], change: (m: Mock) => void): Promise<Mock> {
  const m = await mockCore(page);
  change(m);
  await page.route('**/api/me', (r) => r.fulfill({ json: { userId: 'u', orgId: 'o', name: 'Проверка', roles: ['worker'],
    grants: permissions.map((permission) => ({ permission, scope: 'service', serviceIds: ['s1'] })), memberships: [{ serviceId: 's1', serviceName: 'ЖЭУ № 1', position: 'worker' }] } }));
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  return m;
}
const only = (m: Mock, ...over: Record<string, unknown>[]) => {
  const base = m.tasks.find((t) => t.id === 't1')!;
  m.tasks = over.map((o, i) => ({ ...base, number: i + 1, emergency: false, emergencyGroup: null, hazard: null, ...o }) as unknown as T);
};
const WORKER = ['tasks.view', 'tasks.complete'];
const MASTER = ['tasks.view', 'tasks.assign', 'people.view', 'services.view'];

test('слесарь начал одну из двух заявок: открытой остаётся она, соседняя под кнопку не подставляется', async ({ page }) => {
  const mine = { status: 'assigned', assigneeId: 'u', assigneeName: 'Игорь Слесарев' };
  await enter(page, WORKER, (m) => only(m, { ...mine, id: 't1' }, { ...mine, id: 't2' }));
  await page.locator('tr[data-id="t2"]').click();
  await card(page).getByRole('button', { name: 'Начать работу' }).click();
  await expect(card(page)).toContainText('№2');
  await expect(card(page).getByRole('button', { name: 'Начать работу' })).toHaveCount(0);
  await expect(card(page).getByRole('button', { name: 'Выполнить' })).toBeVisible();
  await expect(card(page)).toContainText('Игорь Слесарев');
});

test('возврат с приёмки виден слесарю в списке и сразу в карточке', async ({ page }) => {
  await enter(page, WORKER, (m) => only(m, { id: 't1', status: 'assigned', assigneeId: 'u', returnReason: 'Не убрали мусор', resultNote: 'Заменил кран' }));
  await expect(page.locator('tr[data-id="t1"]')).toContainText('вернули: Не убрали мусор');
  await page.locator('tr[data-id="t1"]').click();
  await expect(card(page).getByLabel('Что сделано')).toContainText('Не убрали мусор');
  await expect(card(page).getByLabel('Что сделано')).toBeInViewport();
});

test('мастер начинает с неназначенных, а пустая вкладка говорит, где ждут', async ({ page }) => {
  await enter(page, MASTER, (m) => only(m, { id: 't1', status: 'new', assigneeId: null, needsAttention: false }));
  await expect(page.getByRole('tab', { name: /^Не назначены/ })).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('tab', { name: /^Нужен человек/ }).click();
  await expect(page.getByText('Все заявки разобраны')).toHaveCount(0);
  await page.getByRole('button', { name: 'Не назначены: 1' }).click();
  await expect(page.locator('tr[data-id="t1"]')).toBeVisible();
});

test('непонятое обращение: в списке слова жителя, а не одинаковое «выберите вид работ»', async ({ page }) => {
  await enter(page, MASTER, (m) => only(m, { id: 't1', status: 'new', assigneeId: null, needsAttention: true, attentionReason: 'unknown_topic', workTypeId: null, workTypeTitle: null,
    source: { kind: 'messenger', externalId: null }, description: 'Гудит в стене\nПодано жителем через мессенджер.' }));
  await expect(page.locator('tr[data-id="t1"]')).toContainText('Гудит в стене');
  await expect(page.locator('tr[data-id="t1"]')).toContainText('выберите вид работ');
  await expect(page.locator('tr[data-id="t1"]')).not.toContainText('Подано жителем');
});

test('организация закончила: новая с виду заявка говорит, что осталось проверить', async ({ page }) => {
  await enter(page, MASTER, (m) => only(m, { id: 't1', status: 'new', assigneeId: null, needsAttention: false, partnerWork: null }));
  await page.route('**/api/tasks/t1/history', (r) => r.fulfill({ json: { items: [
    { at: new Date(Date.now() - 9e5).toISOString(), action: 'partner_work', reason: 'Лифтовая', actorName: 'Проверка' },
    { at: new Date(Date.now() - 3e5).toISOString(), action: 'partner_work_ended', reason: 'finished', actorName: 'Проверка' }] } }));
  await page.locator('tr[data-id="t1"]').click();
  await expect(card(page).getByLabel('Работа организации')).toContainText('Проверьте результат');
});
