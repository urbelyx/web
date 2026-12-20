import { expect, test } from '@playwright/test';
import { mockCore } from './mock';
import { mockAdmin } from './mockAdmin';

const SECRET = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
const URI = `otpauth://totp/Urbelyx:test?secret=${SECRET}&issuer=Urbelyx`;

const CH = { challenge: 'ch1', number: '47', expiresAt: new Date(Date.now() + 600_000).toISOString(), methods: ['app', 'code'] };
const OK = { token: 'x', expiresAt: '2999-01-01T00:00:00Z', mustChangePassword: false, mustSetUpSecondFactor: false };

async function signIn(page: import('@playwright/test').Page) {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByLabel('Логин').fill('disp.test');
  await page.getByLabel('Пароль').fill('пароль-для-проверки');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
}

test('вход с подтверждением на телефоне: крупное число, панель ждёт, потом пускает', async ({ page }) => {
  await mockCore(page, { signedIn: false });
  let asked = 0;
  await page.route('**/api/auth/login', (route) => route.fulfill({ status: 202, json: CH }));
  await page.route('**/api/auth/login/confirm', (route) => {
    asked += 1;
    return asked < 2 ? route.fulfill({ status: 202, json: { state: 'pending' } }) : route.fulfill({ json: OK });
  });
  await signIn(page);
  await expect(page.getByText('Подтвердите вход на телефоне')).toBeVisible();
  await expect(page.getByLabel('Число для подтверждения: 47')).toHaveText('47');
  await expect(page.getByRole('tab', { name: /Нужен человек/ })).toBeVisible({ timeout: 10_000 });
});

test('вход с кодом: неверный — понятно, верный — вход; отказ на телефоне — обратно ко входу', async ({ page }) => {
  await mockCore(page, { signedIn: false });
  const bodies: Record<string, unknown>[] = [];
  let deny = false;
  await page.route('**/api/auth/login', (route) => route.fulfill({ status: 202, json: CH }));
  await page.route('**/api/auth/login/confirm', (route) => {
    const b = route.request().postDataJSON() as Record<string, unknown>;
    bodies.push(b);
    if (deny) return route.fulfill({ status: 401, json: { code: 'login_denied', message: 'Denied' } });
    if (!b.code) return route.fulfill({ status: 202, json: { state: 'pending' } });
    if (b.code !== '123456') return route.fulfill({ status: 401, json: { code: 'invalid_code', message: 'Invalid code' } });
    return route.fulfill({ json: OK });
  });
  await signIn(page);
  const field = page.getByLabel(/Введите 6 цифр/);
  await field.fill('000000');
  await page.getByRole('button', { name: 'Войти с кодом' }).click();
  await expect(page.getByRole('alert')).toContainText('Код не подходит');
  await field.fill('123456');
  await page.getByRole('button', { name: 'Войти с кодом' }).click();
  await expect(page.getByRole('tab', { name: /Нужен человек/ })).toBeVisible();
  expect(bodies.find((b) => b.code === '123456')).toEqual({ challenge: 'ch1', code: '123456' });
  await page.evaluate(() => localStorage.clear());
  deny = true;
  await signIn(page);
  await expect(page.getByLabel('Логин')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('alert')).toBeVisible();
});

test('обязательный второй шаг: после входа — подключение по QR, затем панель', async ({ page }) => {
  await mockCore(page, { signedIn: false });
  let confirmed = '';
  await page.route('**/api/auth/login', (route) => route.fulfill({ json: { token: 'x', expiresAt: '2999-01-01T00:00:00Z', mustChangePassword: false, mustSetUpSecondFactor: true } }));
  await page.route('**/api/auth/second-factor/**', (route) => {
    if (route.request().url().endsWith('/setup')) return route.fulfill({ json: { secret: SECRET, uri: URI } });
    confirmed = (route.request().postDataJSON() as { code: string }).code;
    return route.fulfill({ status: 204 });
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByLabel('Логин').fill('disp.test');
  await page.getByLabel('Пароль').fill('пароль-для-проверки');
  await page.getByRole('button', { name: 'Войти', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Защитите вход кодом с телефона' })).toBeVisible();
  await expect(page.getByRole('img', { name: /QR-код/ })).toBeVisible();
  await expect(page.getByLabel('Секрет для ручного ввода')).toHaveText('JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP');
  await page.getByLabel('Код из приложения').fill('654321');
  await page.getByRole('button', { name: 'Готово' }).click();
  await expect(page.getByRole('tab', { name: /Нужен человек/ })).toBeVisible();
  expect(confirmed).toBe('654321');
});

test('ядро потребовало второй шаг посреди работы — панель открывает подключение', async ({ page }) => {
  await mockCore(page);
  await page.route('**/api/tasks/t5/history', (route) => route.fulfill({ status: 403, json: { code: 'second_factor_setup_required', message: 'Подключите второй шаг' } }));
  await page.route('**/api/auth/second-factor/setup', (route) => route.fulfill({ json: { secret: SECRET, uri: URI } }));
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Все/ }).click();
  await page.locator('tr[data-id="t5"]').click();
  await expect(page.getByRole('heading', { name: 'Защитите вход кодом с телефона' })).toBeVisible();
});

test('профиль: отключить второй шаг можно только с кодом и если не обязателен; администратор задаёт роли', async ({ page }) => {
  const m = await mockAdmin(page, ['self.view', 'tasks.view', 'people.view', 'people.manage', 'settings.manage']);
  let enabled = true;
  await page.route('**/api/auth/second-factor', (route) => {
    if (route.request().method() === 'DELETE') { m.calls.push({ method: 'DELETE', path: '/auth/second-factor', body: route.request().postDataJSON() }); enabled = false; return route.fulfill({ status: 204 }); }
    return route.fulfill({ json: { enabled, required: false } });
  });
  await page.route('**/api/settings', (route) => {
    if (route.request().method() === 'PATCH') { m.calls.push({ method: 'PATCH', path: '/settings', body: route.request().postDataJSON() }); }
    return route.fulfill({ json: { honorDispatcherClosed: false, emergencyThreshold: 3, emergencyWindowMinutes: 60, secondFactorRoles: [] } });
  });
  await page.route('**/api/people/p1/second-factor', (route) => { m.calls.push({ method: 'DELETE', path: '/people/p1/second-factor', body: null }); return route.fulfill({ status: 204 }); });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/profile');
  await expect(page.getByText('Включён')).toBeVisible();
  await page.getByRole('button', { name: 'Отключить' }).click();
  await page.getByLabel('Код из приложения').fill('111222');
  await page.getByRole('button', { name: 'Отключить' }).first().click();
  await expect.poll(() => m.calls.find((c) => c.path === '/auth/second-factor')?.body).toEqual({ code: '111222' });
  await expect(page.getByRole('button', { name: 'Настроить' })).toBeVisible();
  await page.goto('/#/people');
  await page.getByLabel('Диспетчер').last().check();
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect.poll(() => m.calls.find((c) => c.path === '/settings')?.body).toEqual({ secondFactorRoles: ['dispatcher'] });
  await page.getByText('Петров А. С.').click();
  await page.getByRole('button', { name: 'Сбросить код с телефона' }).click();
  await page.getByRole('button', { name: 'Да, сбросить' }).click();
  await expect.poll(() => m.calls.some((c) => c.path === '/people/p1/second-factor')).toBe(true);
});
