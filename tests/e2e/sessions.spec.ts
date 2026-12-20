import { expect, test, type Page } from '@playwright/test';
import { mockAdmin } from './mockAdmin';

const S = (id: string, client: string, current = false) => ({ id, client, current, createdAt: '2026-12-20T05:00:00Z', expiresAt: '2026-12-21T05:00:00Z', lastSeenAt: '2026-12-20T08:00:00Z', ip: '10.0.0.5' });

async function withSessions(page: Page) {
  const m = await mockAdmin(page, ['self.view', 'tasks.view', 'people.view', 'people.manage']);
  const mine = [S('m1', 'web', true), S('m2', 'android')];
  const theirs = [S('s1', 'android'), S('s2', 'web')];
  await page.route(/\/api\/(me|people\/p1)\/(sessions|logins)/, (route) => {
    const r = route.request();
    const path = new URL(r.url()).pathname.replace(/^\/api/, '');
    m.calls.push({ method: r.method(), path, body: null });
    if (path.endsWith('/logins')) return route.fulfill({ json: { items: [{ at: '2026-12-20T07:00:00Z', result: 'wrong_password', client: 'web', ip: '10.0.0.9' }, { at: '2026-12-20T07:01:00Z', result: 'success', client: 'web', ip: '10.0.0.9' }] } });
    if (r.method() === 'DELETE') {
      const list = path.startsWith('/me') ? mine : theirs;
      const id = path.split('/').pop();
      if (id === 'sessions') list.splice(0); else list.splice(list.findIndex((x) => x.id === id), 1);
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: { items: path.startsWith('/me') ? mine : theirs } });
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  return m;
}

test('профиль: свои входы, текущий завершить нельзя, другой — можно', async ({ page }) => {
  const m = await withSessions(page);
  await page.goto('/#/profile');
  const rows = page.locator('.srow');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('вы сейчас здесь');
  await expect(rows.first().getByRole('button', { name: 'Выйти там' })).toHaveCount(0);
  await rows.nth(1).getByRole('button', { name: 'Выйти там' }).click();
  await expect.poll(() => m.calls.some((c) => c.method === 'DELETE' && c.path === '/me/sessions/m2')).toBe(true);
  await expect(rows).toHaveCount(1);
});

test('сотрудник: завершить все входы с подтверждением, попытки входа видны', async ({ page }) => {
  const m = await withSessions(page);
  await page.goto('/#/people');
  await page.getByText('Петров А. С.').click();
  const card = page.getByLabel('Карточка сотрудника');
  await expect(card.getByText('неверный пароль')).toBeVisible();
  await card.getByRole('button', { name: 'Выйти на всех устройствах' }).click();
  await expect(card.getByText('Пароль останется тем же')).toBeVisible();
  await card.getByRole('button', { name: 'Да, выйти везде' }).click();
  await expect.poll(() => m.calls.some((c) => c.method === 'DELETE' && c.path === '/people/p1/sessions')).toBe(true);
  await expect(card.getByText('Сейчас нигде не вошёл.')).toBeVisible();
});

test('слишком много запросов — понятный текст', async ({ page }) => {
  await mockAdmin(page, ['self.view', 'tasks.view', 'people.view', 'people.manage']);
  await page.route('**/api/me/sessions', (route) => route.fulfill({ status: 429, headers: { 'retry-after': '30' }, json: { code: 'too_many_requests', message: 'Too many requests' } }));
  await page.goto('/#/profile');
  await expect(page.getByRole('alert')).toContainText('Слишком много запросов подряд');
});

test('работник: код входа в приложение — 8 цифр и QR, только для роли «Работник»', async ({ page }) => {
  const m = await withSessions(page);
  await page.route('**/api/people/p1/login-code', (route) => { m.calls.push({ method: 'POST', path: '/people/p1/login-code', body: null });
    return route.fulfill({ json: { code: '12345678', expiresAt: new Date(Date.now() + 600_000).toISOString(), qr: 'URBELYX-STAFF-LOGIN:12345678' } }); });
  await page.goto('/#/people');
  await page.getByText('Петров А. С.').click();
  const card = page.getByLabel('Карточка сотрудника');
  await card.getByRole('button', { name: 'Выдать код входа' }).click();
  await expect(card.getByLabel('Код входа')).toHaveText('1234 5678');
  await expect(card.getByRole('img', { name: 'QR-код входа' })).toBeVisible();
  await expect(card.getByText(/Действует до \d\d:\d\d, один раз/)).toBeVisible();
});
