import { expect, test } from '@playwright/test';
import { mockAdmin } from './mockAdmin';

// Перевод сотрудника, у которого в прежней службе впереди смены: сначала отказ с объяснением, потом явное «убрать».
test('перевод: будущие смены убираются только по подтверждению', async ({ page }) => {
  await mockAdmin(page, ['self.view', 'tasks.view', 'people.view', 'people.manage', 'people.appoint', 'services.view', 'duty.manage']);
  const sent: Record<string, unknown>[] = [];
  await page.route('**/api/people/p1', (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback();
    const body = route.request().postDataJSON() as Record<string, unknown>;
    sent.push(body);
    if (body.removeShifts) return route.fallback();
    return route.fulfill({ status: 409, json: { code: 'shifts_ahead', message: 'В службе, из которой его убирают, у сотрудника впереди смены: 3. Подтвердите, что их нужно убрать' } });
  });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/#/people');
  await page.getByText('Петров А. С.').first().click();
  await page.getByRole('button', { name: 'Убрать', exact: true }).click();
  await page.getByLabel(/Основание/).first().fill('Приказ 1');
  await page.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('впереди смены: 3');
  await page.getByRole('button', { name: 'Убрать смены и сохранить' }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/shots/perevod-smeny.png' });
  await page.getByRole('button', { name: 'Убрать смены и сохранить' }).click();
  await expect.poll(() => sent.map((b) => b.removeShifts)).toEqual([undefined, true]);
  await expect(page.getByRole('button', { name: 'Убрать смены и сохранить' })).toHaveCount(0);
});
