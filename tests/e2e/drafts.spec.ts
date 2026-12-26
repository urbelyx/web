import { expect, test, type Page } from '@playwright/test';
import { mockCore, type Mock } from './mock';

const form = (page: Page) => page.getByLabel('Новая заявка', { exact: true });
const text = (page: Page) => form(page).getByLabel('Что случилось');
const card = (page: Page) => page.getByLabel('Карточка заявки');
const posts = (m: Mock) => m.calls.filter((c) => c.path === '/tasks' && c.method === 'POST');

async function start(page: Page): Promise<Mock> {
  const m = await mockCore(page);
  await page.setViewportSize({ width: 1512, height: 860 });
  await page.goto('/');
  await page.getByRole('tab', { name: /Все/ }).click();
  await page.getByRole('button', { name: 'Новая заявка' }).click();
  return m;
}
async function fill(page: Page) {
  await form(page).getByLabel('Адрес').fill('Учебная 12');
  await form(page).getByRole('button', { name: 'ул. Учебная, 12' }).click();
  await text(page).fill('Течёт стояк');
  await form(page).getByRole('button', { name: 'Течь в квартире' }).click();
}
/** Первые ответы на создание — свои; дальше отвечает выдуманное ядро. Возвращает, что отправляла панель. */
async function answers(page: Page, ...first: ('lost' | 'gateway' | 'refused')[]) {
  const sent: { key: string | undefined; body: unknown }[] = [];
  await page.route('**/api/tasks', (r) => {
    if (r.request().method() !== 'POST') return r.fallback();
    sent.push({ key: r.request().headers()['idempotency-key'], body: r.request().postDataJSON() });
    const how = first.shift();
    if (how === 'lost') return r.abort();
    if (how === 'gateway') return r.fulfill({ status: 502, contentType: 'text/html', body: '<h1>Bad Gateway</h1>' });
    if (how === 'refused') return r.fulfill({ status: 400, json: { code: 'bad_request', message: 'Дом не найден' } });
    return r.fallback();
  });
  return sent;
}

test('черновик цел после другой строки, другого раздела и крестика; стрелки и «/» в тексте не уводят', async ({ page }) => {
  await start(page);
  await form(page).getByLabel('Адрес').fill('Неизвестная 5');
  await text(page).pressSequentially('Гудит 1/2');
  await text(page).press('ArrowDown');
  await expect(text(page)).toHaveValue('Гудит 1/2');
  await page.locator('tr[data-id="t5"]').click();
  await expect(card(page)).toContainText('№1405');
  await page.getByRole('link', { name: 'Как работать' }).click();
  await page.getByRole('link', { name: 'Заявки' }).click();
  await page.getByRole('button', { name: 'Продолжить заявку' }).click();
  await expect(text(page)).toHaveValue('Гудит 1/2');
  await expect(form(page).getByLabel('Адрес')).toHaveValue('Неизвестная 5');
  await page.setViewportSize({ width: 1200, height: 860 }); // крестик есть, только когда карточка выезжает
  await form(page).getByTitle('Закрыть').click();
  await page.getByRole('button', { name: 'Продолжить заявку' }).click();
  await form(page).getByRole('button', { name: 'Убрать черновик' }).click();
  await page.getByRole('button', { name: 'Новая заявка' }).click();
  await expect(text(page)).toHaveValue('');
});

for (const how of ['lost', 'gateway'] as const) {
  test(`ответа нет (${how}): повтор и после ухода из раздела идёт с тем же ключом и теми же данными`, async ({ page }) => {
    await start(page);
    const sent = await answers(page, how);
    await fill(page);
    await form(page).getByRole('button', { name: 'Создать заявку' }).dblclick();
    await expect(form(page).getByRole('alert')).toContainText('вторая не появится');
    await expect(text(page)).toBeDisabled();
    await page.getByRole('link', { name: 'Как работать' }).click();
    await page.getByRole('link', { name: 'Заявки' }).click();
    await page.getByRole('button', { name: 'Продолжить заявку' }).click();
    await form(page).getByRole('button', { name: 'Повторить' }).click();
    await expect(card(page)).toContainText('№1499');
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual(sent[0]);
    await expect(page.getByRole('button', { name: 'Новая заявка' })).toBeVisible();
  });
}

test('ядро отказало: текст на месте, его можно исправить и отправить', async ({ page }) => {
  const m = await start(page);
  await answers(page, 'refused');
  await fill(page);
  await form(page).getByRole('button', { name: 'Создать заявку' }).click();
  await expect(form(page).getByRole('alert')).toContainText('Дом не найден');
  await text(page).fill('Течёт стояк на кухне');
  await form(page).getByRole('button', { name: 'Создать заявку' }).click();
  await expect(card(page)).toContainText('№1499');
  expect(posts(m).map((c) => (c.body as { description: string }).description)).toEqual(['Течёт стояк на кухне']);
});

test('после создания открыта созданная заявка, а не чужая, даже пока список не обновился', async ({ page }) => {
  await start(page);
  await fill(page);
  await page.route('**/api/tasks?**', () => undefined); // список больше не отвечает
  await form(page).getByRole('button', { name: 'Создать заявку' }).click();
  await expect(card(page)).toContainText('№1499');
});

test('ушёл к другой заявке, пока ждали ответа: экран не перехватываем, о новой говорим', async ({ page }) => {
  await start(page);
  let go = () => {};
  const wait = new Promise<void>((r) => { go = r; });
  await page.route('**/api/tasks', async (r) => { if (r.request().method() === 'POST') await wait; return r.fallback(); });
  await fill(page);
  await form(page).getByRole('button', { name: 'Создать заявку' }).click();
  await page.locator('tr[data-id="t5"]').click();
  go();
  const toast = page.getByRole('status').filter({ hasText: 'Заявка №1499 создана' });
  await expect(toast).toBeVisible();
  await expect(card(page)).toContainText('№1405');
  await toast.getByRole('button', { name: 'Открыть' }).click();
  await expect(card(page)).toContainText('№1499');
});

test('вышли из панели — черновика с данными жителя больше нет', async ({ page }) => {
  await start(page);
  await text(page).fill('Телефон жителя и беда');
  await page.getByTitle('Выйти').click();
  await page.getByLabel('Логин').fill('disp.test');
  await page.getByLabel('Пароль').fill('пароль-для-проверки');
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.getByRole('button', { name: 'Новая заявка' }).click();
  await expect(text(page)).toHaveValue('');
});
