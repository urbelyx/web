import { expect, test, type Page } from '@playwright/test';
import { mockCore, type Mock } from './mock';

// Петров (p1) на больничном, за ним заявки №1405 и ещё семь. Всё выдумано.
const DAY = 86_400_000;
async function open(page: Page, width = 1512): Promise<Mock> {
  const m = await mockCore(page);
  await page.route('**/api/absences**', (r) => r.fulfill({ json: { items: [{ id: 'a1', personId: 'p1', personName: 'Петров А. С.', kind: 'sick',
    startsAt: new Date(Date.now() - DAY).toISOString(), endsAt: new Date(Date.now() + 2 * DAY).toISOString(), createdBy: null, createdAt: '' }] } }));
  await page.route('**/api/people/specialties', (r) => r.fulfill({ json: { items: [{ code: 'plumber', title: 'Сантехник' }] } }));
  await page.route(/\/api\/tasks\?.*assigneeId=p1/, (r) => r.fulfill({ json: { nextCursor: null,
    items: m.tasks.filter((t) => t.assigneeId === 'p1' && ['assigned', 'in_progress'].includes(t.status)) } }));
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/');
  return m;
}
const bar = (page: Page) => page.getByLabel('Заявки отсутствующих');
const side = (page: Page) => page.getByLabel('Заявки отсутствующего', { exact: true });
const assigns = (m: Mock) => m.calls.filter((c) => c.path.endsWith('/assign'));

test('заявки заболевшего видны над списком и раздаются: сначала одна, потом остальные', async ({ page }) => {
  const m = await open(page);
  await expect(bar(page)).toContainText('Петров А. С. · на больничном по');
  await expect(bar(page)).toContainText('8 заявок');
  await page.getByRole('button', { name: 'Раздать заявки: Петров А. С.' }).click();
  await expect(side(page).getByRole('listitem')).toHaveCount(8);
  await expect(side(page).getByRole('button', { name: 'Выберите, кому' })).toBeDisabled();
  // Самого заболевшего среди получателей нет.
  await expect(side(page).getByLabel('Кому отдать №1405').locator('option')).toHaveCount(2);
  await side(page).getByLabel('Кому отдать №1405').selectOption('p2');
  await page.screenshot({ path: 'test-results/shots/handout.png' });
  await side(page).getByRole('button', { name: 'Отдать 1 заявку' }).click();
  await expect(side(page).getByRole('listitem')).toHaveCount(7);
  expect(assigns(m)).toHaveLength(1);
  expect(assigns(m)[0]).toMatchObject({ path: '/tasks/t5/assign', body: { assigneeId: 'p2', expectedVersion: 1 } });
  expect(assigns(m)[0]!.key).toBeTruthy();
  await side(page).getByLabel('Всё одному').selectOption('p2');
  await side(page).getByRole('button', { name: 'Отдать 7 заявок' }).click();
  await expect(side(page)).toHaveCount(0);
  await expect(bar(page)).toHaveCount(0);
  expect(assigns(m)).toHaveLength(8);
});

test('одну заявку успел изменить другой: она остаётся с причиной, остальные уходят', async ({ page }) => {
  const m = await open(page);
  await page.getByRole('button', { name: 'Раздать заявки: Петров А. С.' }).click();
  await side(page).getByLabel('Всё одному').selectOption('p2');
  m.tasks.find((t) => t.id === 't5')!.version = 7;
  await side(page).getByRole('button', { name: 'Отдать 8 заявок' }).click();
  await expect(side(page).getByRole('alert')).toContainText('№1405');
  await expect(side(page).getByRole('listitem').filter({ hasText: '№1405' }).first()).toBeVisible();
  await expect(side(page).getByLabel('Кому отдать №1405')).toBeEnabled();
  // Список свежий, поэтому повтор проходит.
  await side(page).getByRole('button', { name: 'Отдать 1 заявку' }).click();
  await expect(side(page)).toHaveCount(0);
  expect(m.tasks.filter((t) => t.assigneeId === 'p1' && t.status === 'assigned')).toHaveLength(0);
});

test('кто отсутствует, узнать не вышло: об этом сказано', async ({ page }) => {
  await mockCore(page);
  await page.route('**/api/absences**', (r) => r.fulfill({ status: 500, json: { code: 'internal', message: 'Внутренняя ошибка' } }));
  await page.goto('/');
  await expect(page.getByText('Не удалось узнать, кто сейчас отсутствует')).toBeVisible();
});

test('узкое окно: раздача выезжает справа и закрывается', async ({ page }) => {
  await open(page, 1100);
  await page.getByRole('button', { name: 'Раздать заявки: Петров А. С.' }).click();
  await expect(side(page)).toBeInViewport();
  await page.screenshot({ path: 'test-results/shots/handout-1100.png' });
  await side(page).getByRole('button', { name: 'Закрыть' }).click();
  await expect(side(page)).toHaveCount(0);
});
