import { expect, test, type Page } from '@playwright/test';
import { mockCore } from './mock';
import { danger, mockSignals, reported, signal, work, type FakeSignal } from './mockSignals';

// Кто принял сигнал и кто делает работу. Всё выдумано.
const at = (m: number) => new Date(Date.now() + m * 60000).toISOString();
const petrov = { id: 'p1', name: 'Петров А. С.' };
const twoDangers = () => signal('a', {
  dangers: [reported(danger('d1', 'gas', 'газ', ['подвал']), 't1', 't2'), reported(danger('d2', 'electricity', 'искрит или бьёт током', ['подъезд 2']), 't3')],
  works: [work('t2', { taskNumber: 1402 }), work('t1', { status: 'in_progress', assigned: true, assignee: petrov, startedAt: at(-20), lastActionAt: at(-5) }),
    work('t3', { taskNumber: 1403, serviceName: 'Электрослужба' })],
});
async function open(page: Page, list: FakeSignal[], path = '/#/signals', width = 1512) {
  await mockCore(page);
  await mockSignals(page, list);
  await page.setViewportSize({ width, height: 860 });
  await page.goto(path);
}
const row = (page: Page, text: string) => page.locator('tr.sig', { hasText: text });

for (const width of [1920, 1512, 1366, 1100]) {
  test(`две опасности, ширина ${width}: по газу работают, у щитка никого`, async ({ page }) => {
    await open(page, [twoDangers()], '/#/signals', width);
    const who = row(page, 'Учебная, 12').getByRole('list', { name: 'Кто делает' });
    await expect(who).toContainText('Петров А. С.');
    await expect(who.getByText('Петров А. С.')).toHaveCSS('display', 'inline');
    await expect(who).toContainText(/в работе с \d\d:\d\d/);
    await expect(who).toContainText(/последнее действие (вчера )?\d\d:\d\d/);
    await expect(who).toContainText('Об этом же ещё 1 обращение без исполнителя');
    await expect(who.getByText('Никто не назначен')).toHaveCount(1);
    await expect(who).toContainText('Электрослужба');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `test-results/shots/works-${width}.png` });
  });
}

test('назначен, но не начал; заявка чужой службы — без имени; много людей свёрнуто', async ({ page }) => {
  const people = ['t1', 't2', 't3', 't4', 't5'].map((id, i) => work(id, { taskNumber: 1401 + i, status: 'assigned', assigned: true, assignee: i ? { id, name: `Рабочий ${i}` } : null }));
  await open(page, [signal('a', { dangers: [reported(danger('d1', 'flood', 'сильно топит'), 't1', 't2', 't3', 't4', 't5')], works: people })]);
  const a = row(page, 'Учебная, 12');
  const who = a.getByRole('list', { name: 'Кто делает' });
  await expect(who).toContainText('Исполнитель назначен');
  await expect(who.getByText('работа не начата')).toHaveCount(3);
  await a.getByRole('button', { name: 'Ещё 2' }).click();
  await expect(who.getByText('работа не начата')).toHaveCount(5);
});

test('начал и заболел: написано, что его нет, а не «в работе»', async ({ page }) => {
  const gone = { status: 'in_progress', assigned: true, away: true, startedAt: at(-120), lastActionAt: at(-120) };
  await open(page, [signal('a', { dangers: [reported(danger('d1', 'gas', 'газ', ['подвал']), 't1'), reported(danger('d2', 'electricity', 'искрит или бьёт током', ['подъезд 2']), 't3')],
    works: [work('t1', { ...gone, assignee: petrov }), work('t3', { ...gone, taskNumber: 1403, status: 'assigned', startedAt: null, serviceName: 'Электрослужба' })] })]);
  const who = row(page, 'Учебная, 12').getByRole('list', { name: 'Кто делает' });
  await expect(who).toContainText(/Петров А\. С\., сейчас отсутствует, работа начата/);
  await expect(who).toContainText('Исполнитель назначен, сейчас отсутствует, работа не начата');
  await expect(who.getByText('сейчас отсутствует').first()).toHaveCSS('color', 'rgb(164, 38, 44)');
  await expect(who).not.toContainText('в работе');
  await page.screenshot({ path: 'test-results/shots/works-away.png' });
});

test('карточка заявки: то же самое рядом с тем, кто принял сигнал', async ({ page }) => {
  await open(page, [{ ...twoDangers(), state: 'accepted', acceptedBy: { id: 'u', name: 'Иванова Елена' }, acceptedAt: at(-10) }], '/#/tasks/t1');
  const card = page.getByLabel('Карточка заявки');
  await expect(card.getByText('Принял: Иванова Елена')).toBeVisible();
  await expect(card.getByRole('list', { name: 'Кто делает' })).toContainText('Петров А. С.');
  await page.screenshot({ path: 'test-results/shots/works-card.png' });
});

test('ядро прежней версии поля не присылает — карточка как раньше', async ({ page }) => {
  await open(page, [signal('a', { works: undefined })]);
  await expect(row(page, 'Учебная, 12').getByText('Никто не принял')).toBeVisible();
  await expect(page.getByText('Кто делает')).toHaveCount(0);
});
