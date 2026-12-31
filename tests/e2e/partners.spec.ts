import { expect, test, type Page } from '@playwright/test';
import { mockCore } from './mock';
import { mockAdmin } from './mockAdmin';

// Организации и дома выдуманы.
const partner = (over: Record<string, unknown> = {}) => ({ id: 'o1', title: 'Пример-Сервис', kinds: ['management'], phone: '+7 900 000-01-01', hours: 'пн–пт 8:00–17:00', note: null, sections: ['Район 9'], contactCheckedAt: '2026-12-20T00:00:00Z', active: true, ...over });
const agreement = { id: 'a1', partnerId: 'o1', partnerTitle: 'Пример-Сервис', performer: 'partner', serviceId: null, houses: 'partner', houseIds: [], workTypeIds: null, emergencyOnly: false, referralAllowed: true, basis: 'письмо', validFrom: '2026-12-01', validTo: null };

async function withHouse(page: Page, opts: { standing: Record<string, unknown>; list?: unknown[] }) {
  const m = await mockCore(page);
  Object.assign(m.tasks.find((x) => x.id === 't4')!, { attentionReason: 'foreign_house', version: 1 });
  await page.route(/\/api\/(partners(\?.*)?$|houses\/h\d+\/(standing|owner)|tasks\/t4\/referral)/, (route) => {
    const r = route.request();
    const path = new URL(r.url()).pathname.replace(/^\/api/, '');
    m.calls.push({ method: r.method(), path, body: r.postDataJSON?.() ?? null, key: r.headers()['idempotency-key'] });
    if (path === '/partners') return route.fulfill({ json: { items: opts.list ?? [partner()] } });
    if (path.endsWith('/referral')) {
      const x = m.tasks.find((y) => y.id === 't4')!;
      Object.assign(x, { status: 'closed', needsAttention: false, resolution: 'contacts_given', closedAt: new Date().toISOString(), version: 2, referral: { kind: 'contacts', partnerId: 'o1', partnerTitle: 'Пример-Сервис', phone: '+7 900 000-01-01', hours: null, acceptedBy: null, acceptedAt: null, note: null, at: new Date().toISOString(), byName: 'Иванова Елена' } });
      return route.fulfill({ json: x });
    }
    return route.fulfill({ json: { source: 'records', serviceId: null, partner: null, serving: [], records: [], history: [], ...opts.standing } });
  });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  await page.getByText('Чужой дом').first().click();
  return { m, card: page.getByRole('complementary', { name: 'Карточка заявки' }) };
}

test('чужой дом: дать контакты, без договорённости передать нельзя', async ({ page }) => {
  const { m, card } = await withHouse(page, { standing: { kind: 'foreign', partner: partner() } });
  await expect(card.getByRole('region', { name: 'Чей дом' })).toContainText('Пример-Сервис');
  await card.getByRole('button', { name: 'Другая организация' }).click();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-card.png` });
  await card.getByLabel('Передать обращение').check();
  await expect(card.getByText(/Нет действующей договорённости/)).toBeVisible();
  await expect(card.getByRole('button', { name: 'Передано, закрыть' })).toBeDisabled();
  await card.getByLabel('Дать жителю контакты').check();
  await expect(card.getByText(/Продиктуйте жителю: Пример-Сервис, \+7 900 000-01-01/)).toBeVisible();
  await card.getByRole('button', { name: 'Контакты даны, закрыть' }).click();
  await expect.poll(() => m.calls.find((c) => c.path === '/tasks/t4/referral')?.body).toEqual({ kind: 'contacts', partnerId: 'o1', expectedVersion: 1 });
  await expect(page.getByText('Предоставлены контакты: Пример-Сервис')).toBeVisible();
});

test('наш дом без ЖЭУ: карточка просит определить участок', async ({ page }) => {
  const { card } = await withHouse(page, { standing: { kind: 'own' } });
  await expect(card.getByRole('region', { name: 'Чей дом' })).toContainText('наш');
  await expect(card.getByText('ЖЭУ не указано. Определите участок и передайте заявку ему.')).toBeVisible();
});

test('несколько организаций у дома: записи СТЭК видны, спора нет', async ({ page }) => {
  const records = [
    { address: 'Район 1, ул. Учебная, д.4', role: 'own', live: true, partner: null },
    { address: 'Район 6, ул. Учебная, д.4', role: 'other', live: true, partner: { id: 'o6', title: 'Вторая', kinds: [] } },
    { address: 'Район 2, ул. Учебная, д.4', role: 'other', live: false, partner: { id: 'o2', title: 'Третья', kinds: ['supply', 'billing'] } },
  ];
  const { card } = await withHouse(page, { standing: { kind: 'own', serviceId: 's1', records } });
  const house = card.getByRole('region', { name: 'Чей дом' });
  await expect(house).toContainText('наш');
  await house.getByText('Записи СТЭК по адресу: 3').click();
  await expect(house.getByText('Вторая, функция не подтверждена')).toBeVisible();
  await expect(house.getByText('Третья, поставляет ресурсы, расчёты и квитанции · не действует')).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-records.png` });
});

test('передача по договорённости: нужно, кто принял', async ({ page }) => {
  const { m, card } = await withHouse(page, { standing: { kind: 'foreign', partner: partner(), serving: [agreement] } });
  await card.getByRole('button', { name: 'Другая организация' }).click();
  await card.getByLabel('Передать обращение').check();
  const send = card.getByRole('button', { name: 'Передано, закрыть' });
  await expect(send).toBeDisabled();
  await card.getByLabel('Кто принял').fill('Диспетчер');
  await send.click();
  await expect.poll(() => m.calls.find((c) => c.path === '/tasks/t4/referral')?.body).toMatchObject({ kind: 'passed', partnerId: 'o1', acceptedBy: 'Диспетчер' });
});

test('наш дом: отдать работу — заявка открыта, потом отметить, чем кончилось', async ({ page }) => {
  const { m, card } = await withHouse(page, { standing: { kind: 'own', serving: [agreement] } });
  const work = { partnerId: 'o1', partnerTitle: 'Пример-Сервис', acceptedBy: 'Выдуманный Приёмщик', acceptedAt: '2026-12-31T06:00:00Z', note: null, at: '2026-12-31T06:00:00Z', byName: 'Иванова Елена' };
  const x = m.tasks.find((y) => y.id === 't4')! as Record<string, unknown>;
  await page.route(/\/api\/tasks\/t4\/(referral|partner-work\/end)$/, (route) => {
    const ends = route.request().url().endsWith('/end');
    m.calls.push({ method: 'POST', path: ends ? '/end' : '/given', body: route.request().postDataJSON(), key: undefined });
    Object.assign(x, { partnerWork: ends ? null : work, version: ends ? 3 : 2 });
    return route.fulfill({ json: x });
  });
  await card.getByRole('button', { name: 'Другая организация' }).click();
  await card.getByLabel('Отдать работу').check();
  await expect(card.getByText(/Заявка останется открытой/)).toBeVisible();
  await card.getByLabel('Кто принял').fill('Выдуманный Приёмщик');
  await card.getByRole('button', { name: 'Отдать работу' }).click();
  await expect(page.getByText('Работу делает Пример-Сервис. Заявка открыта, результат проверяем мы')).toBeVisible();
  // После действия панель сама открывает следующую заявку: возвращаемся к этой.
  await page.locator('tr[data-id="t4"]').click();
  await expect(card.getByText('Работу делает Пример-Сервис', { exact: true })).toBeVisible();
  await expect(card.getByText('у подрядчика')).toBeVisible();
  await expect(card.getByRole('button', { name: 'Другая организация' })).toHaveCount(0);
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-work.png` });
  await card.getByLabel('Что сказали').fill('Нет людей');
  await card.getByRole('button', { name: 'Отказалась' }).click();
  await expect.poll(() => m.calls.find((c) => c.path === '/end')?.body).toEqual({ outcome: 'refused', note: 'Нет людей', expectedVersion: 2 });
  await page.locator('tr[data-id="t4"]').click();
  await expect(card.getByRole('button', { name: 'Другая организация' })).toBeVisible();
});

test('телефон не проверен: контакты не даём; диспетчер решает, чей дом', async ({ page }) => {
  const { m, card } = await withHouse(page, { standing: { kind: 'unclear' }, list: [partner({ contactCheckedAt: null })] });
  await expect(card.getByText('неясно, решает диспетчер')).toBeVisible();
  await card.getByRole('button', { name: 'Решить' }).click();
  await card.getByRole('combobox', { name: /Чей дом/ }).selectOption('o1');
  await card.getByLabel('Откуда известно').fill('письмо организации');
  await card.getByRole('button', { name: 'Сохранить', exact: true }).click();
  await expect.poll(() => m.calls.find((c) => c.path.endsWith('/owner'))?.body).toEqual({ kind: 'partner', partnerId: 'o1', basis: 'письмо организации' });
  await card.getByRole('button', { name: 'Другая организация' }).click();
  await card.getByLabel('Организация').selectOption('o1');
  await expect(card.getByText(/не заполнен или не проверен/)).toBeVisible();
  await expect(card.getByRole('button', { name: 'Контакты даны, закрыть' })).toBeDisabled();
});

/** Свой дом: наша служба на вид работ, без другой организации. */
async function ownDeal(page: Page) {
  await page.getByRole('button', { name: 'Добавить договорённость' }).click();
  await page.locator('.pform select').first().selectOption({ label: 'Наша организация, свои дома' });
  await page.locator('.pform select').nth(1).selectOption({ label: 'Аварийная' });
  await page.locator('.pform select').nth(2).selectOption('own');
  await page.getByLabel('Основание').fill('приказ');
  await page.getByRole('button', { name: 'Записать' }).click();
}

test('администратор ведёт организации и договорённости; без права раздела нет', async ({ page }) => {
  const m = await mockAdmin(page, ['self.view', 'services.view', 'settings.manage', 'partners.manage']);
  const list = [partner({ phone: null, contactCheckedAt: null })];
  const deals: unknown[] = [];
  await page.route(/\/api\/(partners|agreements)/, (route) => {
    const r = route.request();
    const path = new URL(r.url()).pathname.replace(/^\/api/, '');
    const body = r.postDataJSON?.() ?? null;
    m.calls.push({ method: r.method(), path, body });
    if (path === '/partners' && r.method() === 'GET') return route.fulfill({ json: { items: list } });
    if (path.startsWith('/partners/')) { Object.assign(list[0]!, body, { contactCheckedAt: body.contactChecked ? '2026-12-23T00:00:00Z' : null }); return route.fulfill({ json: list[0] }); }
    if (r.method() === 'POST') { deals.push({ ...agreement, id: `a${deals.length + 1}`, ...body, serviceId: body.serviceId ?? null, houseIds: body.houseIds ?? [] }); return route.fulfill({ status: 201, json: deals.at(-1) }); }
    return route.fulfill({ json: { items: deals } });
  });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/#/partners');
  await expect(page.getByText('не заполнен', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Изменить' }).click();
  await page.getByLabel('управляет домами').uncheck();
  await expect(page.getByText(/функция не подтверждена, управляющей не считаем/)).toBeVisible();
  await page.getByLabel('расчёты и квитанции').check();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-kinds.png` });
  await page.getByLabel('Телефон для жителей').fill('+7 900 000-02-02');
  await page.getByLabel(/Телефон проверен/).check();
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByText(/^проверен/)).toBeVisible();
  expect(m.calls.find((c) => c.path === '/partners/o1')?.body).toMatchObject({ kinds: ['billing'] });
  await page.getByRole('button', { name: 'Добавить договорённость' }).click();
  await page.locator('.pform select').first().selectOption('o1');
  await page.getByLabel('Кто делает работу').selectOption('us');
  await page.locator('.pform select').nth(2).selectOption({ label: 'Аварийная' });
  await page.getByLabel('На каких домах').selectOption('listed');
  await page.getByLabel('Адрес дома').fill('Учебная');
  await page.getByRole('button', { name: 'Найти' }).click();
  await page.getByRole('button', { name: 'ул. Учебная, 2' }).click();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-form.png`, fullPage: true });
  await page.getByLabel('Все виды работ').uncheck();
  await page.getByLabel('Нет горячей воды').check();
  await page.getByLabel('Основание').fill('договор');
  await page.getByRole('button', { name: 'Записать' }).click();
  await expect.poll(() => m.calls.find((c) => c.method === 'POST' && c.path === '/agreements')?.body)
    .toMatchObject({ partnerId: 'o1', performer: 'us', serviceId: 's2', houses: 'listed', houseIds: ['h2'], workTypeIds: ['w1'], referralAllowed: false });
  await expect(page.getByText('дома по списку: 1')).toBeVisible();
  await ownDeal(page);
  await expect.poll(() => m.calls.filter((c) => c.method === 'POST' && c.path === '/agreements')[1]?.body)
    .toMatchObject({ partnerId: null, performer: 'us', serviceId: 's2', houses: 'own', workTypeIds: null });
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-list.png` });
});
