// Проверка Codex из повторного ревью 28.12, как прислана: авария пришла в открытую сданную заявку.
import { test, expect } from '@playwright/test';
import { mockCore } from './mock';
import { mockSignals, signal } from './mockSignals';
test('авария в открытой сданной заявке', async ({ page }) => {
  const m = await mockCore(page);
  await page.route('**/api/me', (r) =>
    r.fulfill({
      json: {
        userId: 'u',
        orgId: 'o',
        name: 'Учебный',
        roles: ['chief'],
        memberships: [{ serviceId: 's1', position: 'chief', serviceName: 'Служба' }],
        grants: ['tasks.view', 'tasks.assign', 'tasks.confirm', 'people.view', 'services.view'].map(
          (permission) => ({ permission, scope: 'service', serviceIds: ['s1'] }),
        ),
      },
    }),
  );
  await page.route(/\/api\/tasks\/t7\/reports/, (r) =>
    r.fulfill({
      json: {
        items: [
          { id: 'r1', taskId: 't7', receivedAt: new Date().toISOString(), revision: 1, state: 'awaiting_review' },
        ],
        total: 1,
      },
    }),
  );
  const list: ReturnType<typeof signal>[] = [];
  await mockSignals(page, list);
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/');
  await page.getByRole('tab', { name: /^Все/ }).click();
  await page.locator('tr[data-id="t7"]').click();
  const card = page.getByLabel('Карточка заявки');
  const report = card.getByRole('heading', { name: 'Отчёты с телефона' });
  await expect(report).toBeVisible();
  const button = card.getByRole('button', { name: 'Принять сигнал' });
  expect(await button.count()).toBe(0);
  const task = m.tasks.find((x) => x.id === 't7')!;
  Object.assign(task, { emergency: true, emergencyGroup: 'g', version: 2 });
  list.push(signal('s1', { taskId: 't7', taskNumber: 1407 }));
  await expect(button).toBeVisible({ timeout: 22000 });
  const y = (await card.getByRole('region', { name: /^Сигнал:/ }).boundingBox())!.y;
  const r = (await report.boundingBox())!.y;
  const confirm = card.getByRole('button', { name: 'Подтвердить', exact: true });
  const enabled = (await confirm.count()) > 0 && (await confirm.isEnabled());
  expect.soft(y).toBeLessThan(r);
  expect(enabled).toBe(false);
});
