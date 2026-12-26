import { expect, test } from '@playwright/test';
import { mockCore } from './mock';

const KEYS = ['emergency', 'overdue', 'notTaken', 'unclassified', 'review', 'reviewEmergency', 'notAccepted', 'needsManual', 'reportConfirm', 'reportReview', 'transferRequest', 'transferDispute', 'outageCheck', 'unparsed'];
const day = { open: true, from: '08:00', to: '17:00' };
const rules = () => ({ ...Object.fromEntries(KEYS.map((k) => [k, { steps: [{ afterMinutes: 0, to: ['chief'], anyTime: k === 'emergency' }, { afterMinutes: 60, to: ['deputy'], anyTime: k === 'emergency' }], repeatMinutes: 240, controlMinutes: 120 }])),
  reviewDigestHours: 72, reviewEmergencyDigestHours: 12, digestAt: '09:00', workHours: { mode: 'schedule', timezone: 'Asia/Yekaterinburg', week: Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, day])), closedDates: [], openDates: [] } });

test('порядок сигналов: пустой получатель не сохраняется, набор уходит целиком', async ({ page }) => {
  await mockCore(page);
  let saved: { signalRules?: Record<string, { steps: unknown[] }> } | null = null;
  const settings = { signalRules: rules() };
  await page.route('**/api/me', (r) => r.fulfill({ json: { userId: 'u', orgId: 'o', name: 'Админ', roles: ['admin'], memberships: [], grants: ['self.view', 'settings.manage'].map((permission) => ({ permission, scope: 'org' })) } }));
  await page.route('**/api/settings', (r) => { if (r.request().method() === 'PATCH') { saved = r.request().postDataJSON(); Object.assign(settings, saved); } return r.fulfill({ json: settings }); });
  await page.setViewportSize({ width: 1366, height: 1000 });
  await page.goto('/#/settings');
  const box = page.getByRole('region', { name: 'Порядок сигналов' });
  const rule = box.locator('details', { hasText: 'Просрочена' }).first();
  await rule.locator('summary').click();
  await expect(rule.locator('summary')).toContainText('сразу начальник службы; через 1 ч заместитель. Повтор каждые 4 ч.');
  await rule.getByRole('button', { name: 'Добавить ступень' }).click();
  await expect(box.getByText('Просрочена: у ступени не выбран получатель')).toBeVisible();
  await expect(box.getByRole('button', { name: 'Сохранить' })).toBeDisabled();
  await rule.locator('.step').last().getByRole('button', { name: 'дежурный диспетчер' }).click();
  await page.screenshot({ path: 'test-results/shots/signal-rules.png', fullPage: true });
  await box.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByText('Порядок сигналов сохранён')).toBeVisible();
  expect(saved!.signalRules!.overdue!.steps).toHaveLength(3);
  expect(Object.keys(saved!.signalRules!).sort()).toEqual(Object.keys(rules()).sort());
});
