import { expect, test, type Page } from '@playwright/test';
import { mockCore, type Mock } from './mock';
import { mockSignals, signal } from './mockSignals';

const me = (role: string, grants: [string, string][]) => ({ userId: 'p1', orgId: 'o', name: 'Петров А. С.', roles: [role],
  grants: grants.map(([permission, scope]) => ({ permission, scope })), memberships: [{ serviceId: 's1', serviceName: 'ЖЭУ № 1', position: role }] });
const WORKER = me('worker', [['tasks.view', 'own'], ['tasks.complete', 'own'], ['services.view', 'service']]);
const CHIEF = me('chief', ['tasks.view', 'tasks.assign', 'tasks.confirm', 'services.view', 'people.view', 'duty.view'].map((p) => [p, 'service']));
const on = (page: Page) => page.getByRole('tab', { selected: true });

async function as(page: Page, who: object, prepare: (m: Mock) => void = () => undefined) {
  const m = await mockCore(page);
  prepare(m);
  await page.route('**/api/me', (r) => r.fulfill({ json: who }));
  await page.goto('/');
  return m;
}

test('работник начинает со своих заявок', async ({ page }) => {
  await as(page, WORKER, (m) => { m.tasks = m.tasks.filter((t) => t.assigneeId === 'p1' && t.status === 'assigned'); });
  await expect(on(page)).toContainText('В работе');
  await expect(page.locator('tr[data-id="t5"]')).toBeVisible();
});

test('начальник: сданное первым; сдавать нечего — аварии; свой выбор вкладки не сбивается', async ({ page }) => {
  const m = await as(page, CHIEF);
  await expect(page.locator('tr[data-id="t7"]')).toBeVisible();
  await expect(on(page)).toContainText('Ждут подтверждения');
  m.tasks = m.tasks.filter((t) => t.status !== 'done');
  await page.reload();
  await expect(on(page)).toContainText('Аварии');
  await page.getByRole('tab', { name: /Ждут подтверждения/ }).click();
  await page.getByRole('link', { name: 'Заявки' }).focus();
  await expect(on(page)).toContainText('Ждут подтверждения');
});

test('начатую работу можно отдать другому: предупреждение, специальность, никто не отмечен', async ({ page }) => {
  const m = await mockCore(page);
  await page.route('**/api/people/specialties', (r) => r.fulfill({ json: { items: [{ code: 'plumber', title: 'Сантехник' }] } }));
  await page.route('**/api/people', async (r) => r.fulfill({ json: { items: [
    { id: 'p1', name: 'Петров А. С.', active: true, memberships: [], specialties: ['plumber'] }, { id: 'p2', name: 'Хасанов Т. М.', active: true, memberships: [], specialties: [] }] } }));
  await page.goto('/');
  await page.getByRole('tab', { name: /В работе/ }).click();
  await page.locator('tr[data-id="t6"]').click();
  await page.getByRole('button', { name: 'Отдать другому' }).click();
  await expect(page.getByText('Хасанов Т. М. уже начал работу')).toBeVisible();
  await expect(page.getByRole('radio', { name: /Петров.*Сантехник/ })).not.toBeChecked();
  await expect(page.getByRole('radio', { name: /Хасанов.*специальность не указана/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Выберите, кому' })).toBeDisabled();
  await page.getByRole('radio', { name: /Петров/ }).check();
  await page.getByRole('button', { name: 'Отдать', exact: true }).click();
  await expect.poll(() => m.calls.find((c) => c.path === '/tasks/t6/assign')?.body).toEqual({ assigneeId: 'p1', expectedVersion: 1 });
});

test('описание беды видно в строке и считается уточнением', async ({ page }) => {
  await mockCore(page).then((m) => { m.tasks.find((t) => t.id === 't5')!.description = 'Еле тёплая с утра' as never; });
  await page.goto('/');
  await page.getByRole('tab', { name: /Все/ }).click();
  await expect(page.locator('tr[data-id="t5"]')).toContainText('Нет горячей воды: Еле тёплая с утра');
  await expect(page.locator('tr[data-id="t5"]')).not.toContainText('без уточнения');
});

test('сигнал о сданной работе: «Вижу, проверю», а не «Принять»', async ({ page }) => {
  await mockCore(page);
  await mockSignals(page, [signal('s1', { kind: 'review', canConfirm: false, dangers: [] })]);
  await page.goto('/#/signals');
  await expect(page.getByText('Ещё никто не проверяет')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Принять' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Вижу, проверю' }).click();
  await expect(page.getByText('Проверит: Иванова Елена')).toBeVisible();
});

test('пустой график пугает только там, где заявки получает дежурный', async ({ page }) => {
  await mockCore(page);
  await page.route('**/api/services', (r) => r.fulfill({ json: { items: [['a', 'Аварийная', 'on_duty'], ['b', 'ЖЭУ № 1', 'via_master'], ['c', 'Подъезды', 'manual']]
    .map(([id, title, deliveryMode]) => ({ id, title, deliveryMode, isDefault: false })) } }));
  await page.route('**/api/services/*/duty**', (r) => r.fulfill({ json: { items: [] } }));
  await page.goto('/#/calendar');
  await page.getByLabel('Служба').selectOption({ label: 'Аварийная' });
  const warn = page.getByText('будут ждать в «Нужен человек»');
  await expect(warn).toBeVisible();
  await page.getByLabel('Служба').selectOption({ label: 'ЖЭУ № 1' });
  await expect(page.getByText('раздаёт мастер')).toBeVisible();
  await page.getByLabel('Служба').selectOption({ label: 'Подъезды' });
  await expect(page.getByText('назначают вручную')).toBeVisible();
  await expect(warn).toHaveCount(0);
});
