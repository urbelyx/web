import { expect, test, type Page } from '@playwright/test';

// Живая проверка на тестовом сервере под проверочной учёткой диспетчера.
// Настоящие заявки только читаем. Кнопки нажимаем только на двух своих проверочных заявках и закрываем их.
// Учётка должна быть уже с постоянным паролем (временный этот тест не меняет).
declare const process: { env: Record<string, string | undefined> };
const login = process.env.LIVE_LOGIN ?? '';
const password = process.env.LIVE_PASSWORD ?? '';
const liveToken = process.env.LIVE_TOKEN ?? '';
const shots = process.env.LIVE_SHOTS ?? 'test-results/live';
// Вместо пароля можно дать готовый ключ входа (LIVE_TOKEN): его выдаёт команда ядра people session.
test.skip(!process.env.LIVE_URL || (!liveToken && (!login || !password)), 'нет LIVE_URL и LIVE_TOKEN или LIVE_LOGIN с LIVE_PASSWORD');

const TITLE = 'ПРОВЕРКА ПАНЕЛИ — не выполнять';

async function signIn(page: Page) {
  if (liveToken) {
    await page.addInitScript((t) => localStorage.setItem('urbelyx.session', JSON.stringify({ token: t, expiresAt: '2999-01-01T00:00:00Z', mustChangePassword: false })), liveToken);
    await page.goto('/');
    await expect(page.getByRole('tab', { name: /Нужен человек/ })).toBeVisible();
    return;
  }
  await page.goto('/');
  await page.getByLabel('Логин').fill(login);
  await page.getByLabel('Пароль').fill(password);
  await page.getByRole('button', { name: 'Войти' }).click();
  await expect(page.getByRole('tab', { name: /Нужен человек/ })).toBeVisible();
}

async function token(page: Page): Promise<string> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('urbelyx.session') ?? '{}').token as string);
}

// Проверочная заявка через договор: служба по умолчанию, первый вид работ, адрес без дома.
async function createTestTask(page: Page): Promise<number> {
  const auth = { authorization: `Bearer ${await token(page)}` };
  const services = (await (await page.request.get('/api/services', { headers: auth })).json()).items as { id: string; isDefault: boolean }[];
  const types = (await (await page.request.get('/api/work-types', { headers: auth })).json()).items as { id: string }[];
  const res = await page.request.post('/api/tasks', {
    headers: { ...auth, 'Idempotency-Key': crypto.randomUUID() },
    data: { title: TITLE, workTypeId: types[0]!.id, serviceId: services.find((s) => s.isDefault)!.id, address: { text: 'Проверка панели, 0' } },
  });
  expect(res.status()).toBe(201);
  return (await res.json()).number as number;
}

async function find(page: Page, n: number) {
  await page.getByLabel('Поиск по всем заявкам').fill(`№${n}`);
  await expect(page.getByText(/Поиск по всем заявкам: найдено 1\b/)).toBeVisible();
  await page.locator('tbody tr').first().click();
  await expect(page.getByLabel('Карточка заявки').getByText(`№${n}`)).toBeVisible();
}

test('чтение: список, старые скрыты, фильтры, поиск, карточка и история', async ({ page }) => {
  await signIn(page);
  await page.getByRole('tab', { name: /Все/ }).click();
  await expect(page.locator('tbody tr').first()).toBeVisible();
  await expect(page.getByText(/Старые заявки из СТЭК до запуска разбора \(\d+\)/)).toBeVisible();
  await expect(page.getByText(/СТЭК на связи|Звонки из СТЭК не приходят/)).toBeVisible();
  await page.screenshot({ path: `${shots}/01-spisok.png` });
  await page.locator('tbody tr').first().click();
  await expect(page.getByRole('heading', { name: 'История' })).toBeVisible();
  await page.screenshot({ path: `${shots}/02-kartochka.png` });
  const no = (await page.getByLabel('Карточка заявки').locator('.no b').textContent()) ?? '';
  await page.getByLabel('Поиск по всем заявкам').fill(no);
  await expect(page.getByText(/Поиск по всем заявкам: найдено/)).toBeVisible();
  await page.screenshot({ path: `${shots}/03-poisk.png` });
});

test('кнопки на своих проверочных заявках: другая служба → отмена; без выезда', async ({ page }) => {
  await signIn(page);
  const a = await createTestTask(page);
  const b = await createTestTask(page);
  await find(page, a);
  await page.getByRole('button', { name: 'Другая служба' }).click();
  await page.locator('.opts label').first().click();
  await page.getByLabel('Почему передать').fill('проверка панели');
  await page.getByRole('button', { name: 'Передать', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Передано' })).toBeVisible();
  await find(page, a);
  await page.getByRole('button', { name: 'Отменить', exact: true }).click();
  await page.getByLabel('Ошибка при вводе').check();
  await page.getByRole('button', { name: 'Отменить заявку' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Заявка отменена' })).toBeVisible();
  await find(page, b);
  await page.getByRole('button', { name: 'Без выезда' }).click();
  await page.getByLabel('Консультация, работа не нужна').check();
  await page.getByLabel('Что ответили жителю').fill('проверка панели');
  await page.getByRole('button', { name: 'Закрыть', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Закрыто без выезда' })).toBeVisible();
  await find(page, a);
  await expect(page.getByText(/Отменена/).first()).toBeVisible();
  await page.screenshot({ path: `${shots}/04-proverochnye.png` });
  console.log(`Проверочные заявки: №${a} отменена, №${b} закрыта без выезда`);
});
