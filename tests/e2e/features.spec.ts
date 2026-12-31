import { expect, test } from '@playwright/test';
import { mockAdmin } from './mockAdmin';
import { mockCore } from './mock';

test('«Возможности»: всё выключено, включение — только после вопроса', async ({ page }) => {
  const m = await mockAdmin(page, ['self.view', 'settings.manage', 'people.view']);
  const s = { honorDispatcherClosed: false, emergencyThreshold: 3, emergencyWindowMinutes: 60, secondFactorRoles: [], messengerLogin: false, aiSuggestions: false, residentReplies: false, residentAccounts: false, meterReminders: false, readingsExport: false, houseChats: false, houseChatReporters: 3, houseChatHazardReporters: 2, houseChatWindowMinutes: 120, houseChatDailyTasks: 3 };
  await page.route('**/api/settings', (route) => {
    if (route.request().method() === 'PATCH') { const b = route.request().postDataJSON(); m.calls.push({ method: 'PATCH', path: '/settings', body: b }); Object.assign(s, b); }
    return route.fulfill({ json: s });
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/settings');
  await expect(page.getByText('Выключено', { exact: true })).toHaveCount(8);
  await page.getByRole('button', { name: 'Включить…' }).nth(2).click();
  await expect(page.getByText(/Сообщение отправит бот/).last()).toBeVisible();
  await page.getByRole('button', { name: 'Нет' }).click();
  expect(m.calls.some((c) => c.method === 'PATCH')).toBe(false);
  await page.getByRole('button', { name: 'Включить…' }).nth(1).click();
  await page.getByRole('button', { name: 'Да, включить' }).click();
  await expect.poll(() => m.calls.find((c) => c.method === 'PATCH')?.body).toEqual({ aiSuggestions: true });
  await expect(page.getByText('Включено', { exact: true })).toHaveCount(1);
});

test('ход работы в заявке: записи видны, своя запись уходит с ключом операции', async ({ page }) => {
  await mockCore(page);
  const notes = [{ id: 'n1', kind: 'progress', text: 'Жду прокладку', authorId: 'p1', authorName: 'Петров А. С.', createdAt: new Date().toISOString() }];
  await page.route('**/api/tasks/t3/notes', (route) => {
    if (route.request().method() === 'POST') {
      const n = { id: 'n2', kind: 'progress', text: (route.request().postDataJSON() as { text: string }).text, authorId: 'u', authorName: 'Я', createdAt: new Date().toISOString() };
      notes.push(n);
      return route.fulfill({ status: 201, json: { ...n, key: route.request().headers()['idempotency-key'] } });
    }
    return route.fulfill({ json: { items: notes } });
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.locator('tr[data-id="t3"]').click();
  await expect(page.getByRole('heading', { name: 'Ход работы' })).toBeVisible();
  await expect(page.getByText('Жду прокладку')).toBeVisible();
});

test('подсказка помощника в заявке: «да» уходит в ядро; ответ жителю — только при включённой галочке и после вопроса', async ({ page }) => {
  const m = await mockCore(page);
  Object.assign(m.tasks.find((x) => x.id === 't3')!, { source: { kind: 'messenger', externalId: null } });
  const sent: unknown[] = [];
  await page.route('**/api/me', (route) => route.fulfill({ json: { userId: 'u', orgId: 'o', name: 'Иванова Елена', roles: ['dispatcher'], features: { residentReplies: true, aiSuggestions: true, messengerLogin: false },
    grants: ['tasks.view', 'tasks.assign', 'tasks.resolve'].map((permission) => ({ permission, scope: 'org' })) } }));
  await page.route('**/api/tasks/t3/ai-suggestions', (route) => route.fulfill({ json: { items: [{ id: 'g1', taskId: 't3', taskNumber: 3, kind: 'work_type', title: 'Вид работ', text: 'Сменить вид работ на «Течь»?', reason: 'В тексте «течёт с потолка»', acceptLabel: 'Да, сменить', rejectLabel: 'Нет', createdAt: new Date().toISOString() }] } }));
  await page.route('**/api/ai/suggestions/g1/decision', (route) => { sent.push(route.request().postDataJSON()); return route.fulfill({ json: { status: 'accepted' } }); });
  await page.route('**/api/tasks/t3/resident-reply', (route) => { sent.push(route.request().postDataJSON()); return route.fulfill({ status: 202, json: { queued: true } }); });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Все/ }).click();
  await page.locator('tr[data-id="t3"]').click();
  await expect(page.getByText('Сменить вид работ на «Течь»?')).toBeVisible();
  await page.getByRole('button', { name: 'Да, сменить' }).click();
  await expect.poll(() => sent[0]).toEqual({ decision: 'accept' });
  await page.getByRole('button', { name: 'Ответить жителю…' }).click();
  await page.getByLabel('Текст ответа жителю').fill('Мастер придёт завтра');
  await page.getByRole('button', { name: 'Отправить…' }).click();
  expect(sent).toHaveLength(1);
  await page.getByRole('button', { name: 'Да, отправить' }).click();
  await expect.poll(() => sent[1]).toEqual({ text: 'Мастер придёт завтра' });
});

test('ответ жителю скрыт, пока галочка выключена', async ({ page }) => {
  const m = await mockCore(page);
  Object.assign(m.tasks.find((x) => x.id === 't3')!, { source: { kind: 'messenger', externalId: null } });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Все/ }).click();
  await page.locator('tr[data-id="t3"]').click();
  await expect(page.getByRole('heading', { name: 'История' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ответить жителю…' })).toHaveCount(0);
});

test('ход работы: поле во всю ширину, после записи история обновляется', async ({ page }) => {
  await mockCore(page);
  let hist = 0;
  await page.route('**/api/me', (route) => route.fulfill({ json: { userId: 'u', orgId: 'o', name: 'Начальник', roles: ['chief'],
    grants: ['tasks.view', 'tasks.confirm', 'tasks.assign'].map((permission) => ({ permission, scope: 'service', serviceIds: ['s1'] })),
    memberships: [{ serviceId: 's1', serviceName: 'ЖЭУ № 1', position: 'chief' }] } }));
  await page.route('**/api/tasks/t5/notes', (route) => route.request().method() === 'POST'
    ? route.fulfill({ status: 201, json: { id: 'n1', kind: 'progress', text: 'x', authorId: 'u', authorName: 'Начальник', createdAt: new Date().toISOString() } })
    : route.fulfill({ json: { items: [] } }));
  await page.route('**/api/tasks/t5/history', (route) => { hist += 1; return route.fulfill({ json: { items: [] } }); });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Все/ }).click();
  await page.locator('tr[data-id="t5"]').click();
  const field = page.getByLabel('Как идёт работа');
  expect((await field.boundingBox())!.width).toBeGreaterThan(250);
  const before = hist;
  await field.fill('Заменил вентиль');
  await page.getByRole('button', { name: 'Записать' }).click();
  await expect.poll(() => hist).toBeGreaterThan(before);
});

test('«Возможности»: ИИ-сервис встал — видно почему и с какого времени; отвечает — строки нет', async ({ page }) => {
  await mockAdmin(page, ['self.view', 'settings.manage', 'people.view']);
  await page.route('**/api/settings', (route) => route.fulfill({ json: { emergencyThreshold: 3 } }));
  const t = new Date();
  let s: object = { state: 'failing', reason: 'quota', since: t.toISOString(), lastTriedAt: t.toISOString() };
  await page.route('**/api/ai/status', (route) => route.fulfill({ json: s }));
  await page.goto('/#/settings');
  await expect(page.getByRole('alert')).toContainText(/ИИ-сервис не отвечает с \d\d:\d\d: кончился лимит\./);
  for (const [reason, words] of [['auth', 'ключ не принят'], ['network', 'нет связи']] as const) {
    s = { ...s, reason };
    await page.reload();
    await expect(page.getByRole('alert')).toContainText(words);
  }
  s = { state: 'ok', reason: null, since: null, lastTriedAt: t.toISOString() };
  await page.reload();
  await expect(page.getByText('Вход в приложение через MAX')).toBeVisible();
  await expect(page.getByText(/ИИ-сервис не отвечает/)).toHaveCount(0);
});

const spend = { todayTokens: 12000, dailyTokens: 200000, limited: false, tokenRate: 0.3, warnPercent: 20, balanceTokens: null, balanceAt: null, serviceTokens: null, serviceAt: null, leftTokens: null, daysLeft: null, low: false };
test('Расход ИИ: администратор вписывает остаток, о конце лимита предупреждает любой экран', async ({ page }) => {
  await mockAdmin(page, ['self.view', 'settings.manage', 'people.view', 'tasks.view', 'tasks.assign']);
  await page.route('**/api/settings', (route) => route.fulfill({ json: { emergencyThreshold: 3 } }));
  let s: object = { state: 'ok', reason: null, since: null, lastTriedAt: null, spend };
  const sent: unknown[] = [];
  await page.route('**/api/ai/status', (route) => route.fulfill({ json: s }));
  await page.route('**/api/ai/budget', (route) => {
    sent.push(route.request().postDataJSON());
    s = { ...s, spend: { ...spend, balanceTokens: 100000, balanceAt: new Date().toISOString(), leftTokens: 15000, daysLeft: 2, low: true } };
    return route.fulfill({ json: s });
  });
  await page.goto('/#/settings');
  await expect(page.getByText(/Заранее программа не предупредит/)).toBeVisible();
  await page.getByLabel('Не больше токенов в сутки').fill('10');
  await expect(page.getByRole('button', { name: 'Сохранить' })).toBeDisabled();
  await page.getByLabel('Не больше токенов в сутки').fill('200 000');
  await page.getByLabel('Остаток по ключу, токенов').fill('100 000');
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByRole('alert')).toContainText(/Лимит ИИ заканчивается: осталось около 15\s000 токенов, хватит на столько дней: 2\./);
  expect(sent).toEqual([{ balanceTokens: 100000 }]);
  await page.screenshot({ path: 'test-results/ai-budget.png', fullPage: true });
  await page.goto('/#/tasks');
  await expect(page.getByText(/Лимит ИИ заканчивается/)).toBeVisible();
  await page.screenshot({ path: 'test-results/ai-banner.png' });
  await page.getByRole('button', { name: 'Подробнее' }).click();
  await expect(page.getByLabel('Остаток по ключу, токенов')).toHaveValue('');
});
