import { expect, test, type Page } from '@playwright/test';
import { mockCore } from './mock';
import { mockSignals, signal, type FakeSignal } from './mockSignals';

async function enter(page: Page, list: FakeSignal[], path = '/') {
  const m = await mockCore(page);
  const calls = await mockSignals(page, list);
  await page.setViewportSize({ width: 1512, height: 860 });
  await page.goto(path);
  return { m, calls };
}
const nav = (page: Page) => page.getByRole('link', { name: /Сигналы/ });
const row = (page: Page, text: string) => page.locator('tr.sig', { hasText: text });
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/shots/${name}.png` });

test('список: принять, передать дальше; доставка отдельно от принятия', async ({ page }) => {
  const { calls } = await enter(page, [signal('a'), signal('b', { kind: 'overdue', taskId: 't5', taskNumber: 1405, addressText: 'ул. Учебная, 6', canConfirm: false, unreached: true })]);
  await expect(nav(page).locator('em')).toHaveText('2');
  await nav(page).click();
  const a = row(page, 'ул. Учебная, 12');
  await a.getByRole('button', { name: 'Кому сообщили: 2' }).click();
  await expect(a.getByText('Иванова Елена, дежурный диспетчер')).toBeVisible();
  await expect(a.getByText(/только в панели и приложении/)).toBeVisible();
  await expect(a.getByText('Никто не принял')).toBeVisible();
  await expect(row(page, 'Учебная, 6').getByText(/Все получатели недоступны/)).toBeVisible();
  await shot(page, 'signals');
  await a.getByRole('button', { name: 'Принять' }).click();
  await expect(a.getByText('Принял: Иванова Елена')).toBeVisible();
  await a.getByRole('button', { name: 'Передать дальше' }).click();
  await expect(a.getByText('Передан, ждёт нового')).toBeVisible();
  expect(calls.map((c) => c.path)).toEqual(['a/accept', 'a/release']);
  expect(calls.every((c) => !!c.key)).toBe(true);
});

test('авария: снять пометку только после подтверждения, подтвердить сразу', async ({ page }) => {
  const { calls } = await enter(page, [signal('a'), signal('b', { subjectId: 'g2', addressText: 'ул. Учебная, 7' })], '/#/signals');
  await row(page, 'Учебная, 12').getByRole('button', { name: 'Подтвердить аварию' }).click();
  await expect(row(page, 'Учебная, 12').getByText('Авария подтверждена')).toBeVisible();
  await row(page, 'Учебная, 7').getByRole('button', { name: 'Не авария' }).click();
  expect(calls).toHaveLength(1);
  await row(page, 'Учебная, 7').getByRole('button', { name: 'Да, снять' }).click();
  await expect(row(page, 'Учебная, 7')).toHaveCount(0);
});

test('авария устранена: сначала вопрос; назвали новую опасность — отказ, решение заново по свежей карточке', async ({ page }) => {
  const { calls } = await enter(page, [signal('a', { dangerNow: '2026-12-23T10:05:00.000Z' })], '/#/signals');
  const a = row(page, 'Учебная, 12');
  await a.getByRole('button', { name: 'Авария устранена' }).click();
  await expect(a.getByText('Опасности больше нет?')).toBeVisible();
  expect(calls).toHaveLength(0);
  await shot(page, 'signals-resolve');
  await a.getByRole('button', { name: 'Да, устранена' }).click();
  await expect(a.getByRole('alert')).toContainText('опасности в нём изменились');
  await expect(a.getByText('Опасности больше нет?')).toHaveCount(0);
  await a.getByRole('button', { name: 'Авария устранена' }).click();
  await a.getByRole('button', { name: 'Да, устранена' }).click();
  await expect(a).toHaveCount(0);
  expect(calls).toHaveLength(2);
  expect(calls[0]).toMatchObject({ path: 'a/resolve', body: { dangerAt: '2026-12-23T10:00:00.000Z' } });
  expect(calls.at(-1)).toMatchObject({ path: 'a/resolve', body: { dangerAt: '2026-12-23T10:05:00.000Z' } });
});

test('несколько опасностей: отметить закончившиеся, об остальных сигнал остаётся', async ({ page }) => {
  const at = '2026-12-23T10:00:00.000Z';
  const { calls } = await enter(page, [signal('a', { dangers: [{ kind: 'gas', at }, { kind: 'burst', at }] })], '/#/signals');
  const a = row(page, 'Учебная, 12');
  await expect(a.getByText('Опасности: газ, прорыв горячей воды')).toBeVisible();
  await a.getByRole('button', { name: 'Авария устранена' }).click();
  await expect(a.getByRole('button', { name: 'Готово' })).toBeDisabled();
  await a.getByLabel('газ').check();
  await shot(page, 'signals-dangers');
  await a.getByRole('button', { name: 'Готово' }).click();
  await expect(a.getByText('Опасность: прорыв горячей воды')).toBeVisible();
  await a.getByRole('button', { name: 'Не авария' }).click();
  await a.getByRole('button', { name: 'Да, снять' }).click();
  await expect(a).toHaveCount(0);
  expect(calls.map((c) => c.body)).toEqual([{ dangerAt: at, kinds: ['gas'] }, { dangerAt: at, kinds: ['burst'] }]);
});

test('из сигнала открывается его заявка, в карточке тот же сигнал и кнопки', async ({ page }) => {
  await enter(page, [signal('a', { kind: 'unclassified', taskId: 't3', taskNumber: 1403, addressText: 'ул. Учебная, 4', canConfirm: false })], '/#/signals');
  await page.getByRole('button', { name: 'ул. Учебная, 4' }).click();
  const card = page.getByLabel('Карточка заявки');
  await expect(card.getByText('№1403')).toBeVisible();
  await card.getByRole('button', { name: 'Взять на разбор' }).click();
  await expect(card.getByText('Принял: Иванова Елена')).toBeVisible();
  await shot(page, 'signals-card');
});

test('чужой адрес не показываем, если ядро его не дало; сводка — директору', async ({ page }) => {
  await enter(page, [signal('a', { addressText: null, title: 'Заявка другой службы' })], '/#/signals');
  await expect(page.locator('tr.sig').getByText('Заявка другой службы')).toBeVisible();
  await expect(page.locator('tr.sig .lnk.open')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Сводка' }).click();
  await expect(page.getByText('Просрочены: 140, показаны первые 1')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Сигналы, которые никто не принял' }).getByText('не назначен')).toBeVisible();
  await shot(page, 'signals-digest');
});

test('повтор того же сигнала снова подаёт звук, без перемен — тихо', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __n: string[]; Notification: unknown };
    w.__n = [];
    class N { static permission = 'granted'; onclick = null; constructor(t: string) { w.__n.push(t); } close() {} }
    w.Notification = N;
    Object.defineProperty(document, 'hidden', { get: () => true });
  });
  await page.clock.install();
  const s = signal('a');
  await enter(page, [s]);
  await expect(nav(page).locator('em')).toHaveText('1');
  const notes = () => page.evaluate(() => (window as unknown as { __n: string[] }).__n);
  await page.clock.runFor(21_000);
  expect(await notes()).toEqual([]);
  s.recipients[0]!.notifiedAt = new Date(Date.now() + 60000).toISOString();
  await page.clock.runFor(11_000);
  await expect.poll(notes).toEqual(['Urbelyx: возможная авария']);
  await page.clock.runFor(21_000);
  expect(await notes()).toHaveLength(1);
});
