import { expect, test, type Page } from '@playwright/test';
import { mockCore, QUIET_HOUSE, TASKS, type Mock } from './mock';

// Что происходит по адресу. Всё выдумано.
const at = (m: number) => new Date(Date.now() + m * 60000).toISOString();
const line = (id: string, over: object = {}) => ({ id, number: 1400, visible: true, title: 'Нет горячей воды', premise: null, entrance: null, serviceId: 's1', serviceName: 'ЖЭУ № 1',
  status: 'new', assigned: false, assigneeName: null, away: false, startedAt: null, receivedAt: at(-30), emergency: false, emergencyConfirmed: false, ...over });
const FULL = {
  complete: true, owner: { kind: 'own', partnerTitle: null }, total: 6, today: { requests: 7, premises: 4 },
  outages: [{ id: 'o1', resource: 'cold_water', kind: 'emergency', state: 'active', startsAt: at(-60), endsAt: at(60), overdue: false, places: [] }],
  tasks: [line('t1', { premise: 'кв. 31', emergency: true }), line('x1', { title: 'Искрит щиток', serviceName: 'Электрослужба', visible: false, emergency: true }),
    line('t2', { premise: 'кв. 8', status: 'in_progress', assigned: true, assigneeName: 'Петров А. С.', startedAt: at(-20) }),
    line('x2', { title: 'Течь в подвале', serviceName: 'Аварийная', status: 'in_progress', assigned: true, away: true, startedAt: at(-90) }),
    line('t77', { title: 'Не горит лампа в подъезде', entrance: '2' }), line('t6', { title: 'Засор канализации', premise: '31', status: 'done', assigned: true })],
};

async function open(page: Page, answer: () => object | null, path = '/#/tasks/t1', width = 1512): Promise<Mock> {
  const m = await mockCore(page);
  await page.route('**/api/houses/*/now', (r) => { const a = answer(); return a ? r.fulfill({ json: a }) : r.fulfill({ status: 503, json: { code: 'unavailable', message: 'Ядро недоступно' } }); });
  await page.setViewportSize({ width, height: 860 });
  await page.goto(path);
  return m;
}
const block = (page: Page) => page.getByRole('region', { name: 'По этому адресу' });
async function newAt12(page: Page, flat = '') {
  await page.getByRole('button', { name: 'Новая заявка' }).click();
  await page.getByLabel('Адрес', { exact: true }).fill('Учебная');
  await page.getByRole('button', { name: 'ул. Учебная, 12' }).click();
  if (flat) await page.getByLabel('Квартира').fill(flat);
}

for (const width of [1920, 1512, 1366, 1100]) {
  test(`карточка, ширина ${width}: отключение, соседняя служба, та же квартира первой`, async ({ page }) => {
    await open(page, () => FULL, '/#/tasks/t1', width);
    const b = block(page);
    await expect(b).toContainText(/Нет холодной воды, обещают к/);
    const items = b.getByRole('listitem');
    await expect(items).toHaveCount(4);
    await expect(items.first()).toContainText('Из этой же квартиры');
    await expect(items.first()).toContainText('Засор канализации');
    await expect(items.nth(1)).toContainText(/Искрит щиток.*Электрослужба, .*\d\d:\d\d · никто не назначен/);
    await expect(items.nth(1).getByRole('button')).toHaveCount(0);
    await expect(items.nth(3)).toContainText('сейчас отсутствует');
    await expect(b).toContainText('Сегодня в доме 7 обращений из 4 квартир');
    await b.getByRole('button', { name: 'Показать все 5' }).click();
    await expect(items).toHaveCount(5);
    expect(await b.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await b.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/shots/housenow-card-${width}.png` });
  });
}

test('новая заявка: видно ещё до записи, можно открыть заявку и вернуться к черновику', async ({ page }) => {
  await open(page, () => FULL, '/#/tasks');
  await newAt12(page, '31');
  await expect(block(page).getByRole('listitem')).toHaveCount(3);
  await expect(block(page).getByText('Из этой же квартиры')).toHaveCount(1);
  await page.screenshot({ path: 'test-results/shots/housenow-new.png' });
  await block(page).getByRole('button', { name: 'Засор канализации' }).click();
  await expect(page.getByLabel('Карточка заявки')).toContainText('№1406');
  await page.getByRole('button', { name: 'Продолжить заявку' }).click();
  await expect(page.getByLabel('Квартира')).toHaveValue('31');
});

test('заявки ещё нет в списке: открывается она, а не чужая; не открылась — так и сказано', async ({ page }) => {
  await open(page, () => FULL);
  let ok = false;
  await page.route('**/api/tasks/t77', (r) => (ok ? r.fulfill({ json: { ...TASKS[0], id: 't77', number: 1477, emergencyGroup: null, emergency: false, title: 'Не горит лампа в подъезде' } }) : r.fulfill({ status: 404, json: { code: 'not_found', message: 'Заявка не найдена' } })));
  await block(page).getByRole('button', { name: 'Показать все 5' }).click();
  const lamp = block(page).getByRole('button', { name: 'Не горит лампа' });
  await lamp.click();
  await expect(page.getByText('Заявка не открылась.')).toBeVisible();
  await expect(page.getByLabel('Карточка заявки')).toContainText('№1401');
  ok = true;
  await lamp.click();
  await expect(page.getByLabel('Карточка заявки')).toContainText('№1477');
});

test('не загрузилось — не «ничего нет»; после повтора видно, что проверено', async ({ page }) => {
  let up = false;
  await open(page, () => (up ? QUIET_HOUSE : null));
  await expect(block(page).getByRole('alert')).toContainText('Не удалось узнать');
  await expect(block(page)).not.toContainText('нет.');
  up = true;
  await block(page).getByRole('button', { name: 'Повторить' }).click();
  await expect(block(page)).toContainText('Других заявок и отключений в доме нет.');
});

test('чужой дом виден в новой заявке; начальнику посторонней службы сказано, что видно не всё', async ({ page }) => {
  await open(page, () => ({ ...QUIET_HOUSE, complete: false, outages: null, today: null, owner: { kind: 'foreign', partnerTitle: 'УК «Пример»' } }), '/#/tasks');
  await newAt12(page);
  await expect(block(page)).toContainText('Дом другой организации: УК «Пример».');
  await expect(block(page)).toContainText('Заявки остальных служб вам не видны.');
});

test('закрытая заявка блок не показывает', async ({ page }) => {
  const m = await open(page, () => FULL);
  await expect(block(page)).toBeVisible();
  m.tasks[0]!.status = 'closed';
  await page.reload();
  await expect(page.getByLabel('Карточка заявки')).toContainText('№1401');
  await expect(block(page)).toHaveCount(0);
});
