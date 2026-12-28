import { expect, test, type Page } from '@playwright/test';
import { mockCore } from './mock';
import { mockSignals, signal } from './mockSignals';

const at = (m: number) => new Date(Date.now() + m * 60000).toISOString();
// Выдуманный отчёт: заявку передали, пока у работника не было сети, а новый исполнитель уже приступил.
const REPORT = { id: 'r1', taskId: 't6', taskNumber: 1406, workTypeTitle: 'Засор канализации', authorId: 'p1', authorName: 'Петров А. С.', serviceId: 's1', serviceName: 'ЖЭУ № 1',
  chainId: 'r1', revision: 1, text: 'Прочистил стояк, вода уходит', fieldResult: null, state: 'awaiting_review', holdReason: 'reassigned',
  changes: [{ field: 'premise', from: '12', to: '14' }], contentStamp: 's', otherWork: null, photos: [], photosExpected: 0, photosUploaded: 0,
  performedAt: at(-120), composedAt: at(-110), sentAt: at(-5), receivedAt: at(-5), clockSkewSeconds: 900, currentWorkStarted: true,
  timeline: [{ event: 'performed', at: at(-120), clock: 'phone' }, { event: 'reassigned', at: at(-60), clock: 'server' }, { event: 'received', at: at(-5), clock: 'server' }],
  opinion: null, opinionByName: null, opinionAt: null, decidedByName: null, decidedAt: null, decisionNote: null, allowed: ['accept', 'reject', 'opinion'] };

async function mockReports(page: Page, conflict = false, over: Record<string, unknown> = {}) {
  await mockCore(page);
  const sent: { path: string; body: unknown; key?: string }[] = [];
  let r: Record<string, unknown> = { ...REPORT, ...over };
  await page.route(/\/api\/(task-reports|tasks\/t\d+\/reports)/, (route) => {
    const path = new URL(route.request().url()).pathname.replace('/api', '');
    if (route.request().method() === 'POST') {
      sent.push({ path, body: route.request().postDataJSON(), key: route.request().headers()['idempotency-key'] });
      if (conflict) { r = { ...r, text: 'Прочистил стояк и лежак' }; return route.fulfill({ status: 409, json: { code: 'bad_state', message: 'По отчёту уже есть решение' } }); }
      r = { ...r, state: path.endsWith('/accept') ? 'accepted' : path.endsWith('/recheck') ? 'recheck' : 'rejected', allowed: [], decidedByName: 'Иванова Елена' };
      return route.fulfill({ json: r });
    }
    if (path === '/task-reports/r1') return route.fulfill({ json: r });
    const items = path === '/task-reports' ? (r.state === 'awaiting_review' ? [r] : []) : path === '/tasks/t6/reports' ? [r] : [];
    return route.fulfill({ json: { items, total: items.length } });
  });
  await page.setViewportSize({ width: 1512, height: 900 });
  await page.goto('/');
  return sent;
}

test('начальник принимает отчёт прежнего исполнителя и отдельно решает о текущей работе', async ({ page }) => {
  const sent = await mockReports(page);
  await page.getByRole('status').filter({ hasText: 'Отчёты с телефонов ждут' }).getByRole('button', { name: 'Показать' }).click();
  await page.getByRole('button', { name: 'Отчёт по №1406' }).click();
  const side = page.getByLabel('Отчёт работника');
  await expect(side).toContainText('Работа выполнена, указал работник · по часам телефона');
  await expect(side).toContainText('Часы телефона расходятся с сервером на 15 мин.');
  await page.screenshot({ path: 'test-results/shots/report.png' });
  await side.getByRole('button', { name: 'Принять отчёт' }).click();
  await expect(side.getByRole('button', { name: 'Принять отчёт' })).toBeDisabled();
  await side.getByLabel('Принять, работа продолжается').check();
  await side.getByRole('button', { name: 'Принять отчёт' }).click();
  await expect(side).toContainText('Решил');
  await expect(page.getByText('Отчёты с телефонов ждут')).toHaveCount(0);
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ path: '/task-reports/r1/accept', body: { currentWork: 'continue' } });
  expect(sent[0]!.key).toBeTruthy();
});

test('отчёт успели изменить: ошибка видна, данные свежие, решение не повторяется само', async ({ page }) => {
  const sent = await mockReports(page, true);
  await page.getByRole('status').filter({ hasText: 'Отчёты с телефонов ждут' }).getByRole('button', { name: 'Показать' }).click();
  await page.getByRole('button', { name: 'Отчёт по №1406' }).click();
  const side = page.getByLabel('Отчёт работника');
  await side.getByRole('button', { name: 'Не принимать' }).click();
  await side.getByLabel('Почему отчёт не принят').fill('Нет фото');
  await side.getByRole('button', { name: 'Не принимать' }).click();
  await expect(side.getByRole('alert')).toContainText('По отчёту уже есть решение');
  await expect(side).toContainText('Прочистил стояк и лежак');
  expect(sent).toHaveLength(1);
});

test('в карточке заявки отчёт виден и открывается', async ({ page }) => {
  await mockReports(page);
  await page.getByRole('tab', { name: /В работе/ }).click();
  await page.locator('tr[data-id="t6"]').click();
  await page.getByLabel('Карточка заявки').getByRole('button', { name: 'Открыть', exact: true }).click();
  await expect(page.getByLabel('Отчёт работника')).toContainText('Прочистил стояк');
  await page.getByRole('button', { name: 'Закрыть отчёт' }).click();
  await expect(page.getByLabel('Карточка заявки')).toBeVisible();
});

test('работа сдана: отчёт выше сигнала, а авария выше отчёта', async ({ page }) => {
  await mockReports(page);
  await page.route(/\/api\/tasks\/t7\/reports/, (route) => route.fulfill({ json: { items: [{ ...REPORT, taskId: 't7' }], total: 1 } }));
  const list = [signal('s1', { taskId: 't7', kind: 'overdue', dangers: [], canConfirm: false })];
  await mockSignals(page, list);
  await page.goto('/');
  await page.getByRole('tab', { name: /Все/ }).click();
  await page.locator('tr[data-id="t7"]').click();
  const card = page.getByLabel('Карточка заявки');
  const above = async () => (await card.getByRole('heading', { name: 'Отчёты с телефона' }).boundingBox())!.y
    < (await card.getByRole('button', { name: 'Принять сигнал' }).boundingBox())!.y;
  await expect(card.getByRole('button', { name: 'Принять сигнал' })).toBeVisible();
  expect(await above()).toBe(true);
  list.splice(0, 1, signal('s1', { taskId: 't7' }));
  await page.goto('/');
  await page.getByRole('tab', { name: /Все/ }).click();
  await page.locator('tr[data-id="t7"]').click();
  await expect(card.getByRole('button', { name: 'Принять сигнал' })).toBeVisible();
  expect(await above()).toBe(false);
});

// Работника отключили во время отправки: из трёх фото дошло одно.
const OFF = { holdReason: 'author_off', authorOffAt: at(-4), photosExpected: 3, photosUploaded: 1, changes: [], currentWorkStarted: false };

test('отчёт отключённого: видно, что неполный; диспетчер назначает повторную проверку, но не принимает', async ({ page }) => {
  const sent = await mockReports(page, false, { ...OFF, allowed: ['recheck'] });
  await page.route(/\/api\/tasks\/t6$/, (route) => route.fulfill({ json: { id: 't6', serviceId: 's1' } }));
  const waiting = page.getByRole('status').filter({ hasText: 'Отчёты с телефонов ждут' });
  await waiting.getByRole('button', { name: 'Показать' }).click();
  await expect(waiting).toContainText('Отчёт неполный: получено 1 из 3 фото');
  await page.getByRole('button', { name: 'Отчёт по №1406' }).click();
  const side = page.getByLabel('Отчёт работника');
  await expect(side).toContainText('Работника отключили, сама работа не сдана');
  await expect(side.getByRole('button', { name: 'Принять отчёт' })).toHaveCount(0);
  await side.getByRole('button', { name: 'Повторная проверка' }).click();
  await expect(side.getByRole('button', { name: 'Назначить проверку' })).toBeDisabled();
  await expect(side.getByLabel('Петров А. С.')).toHaveCount(0);
  await side.getByRole('radio').first().check();
  await side.getByLabel('Что проверить').fill('Проверить стояк');
  await page.screenshot({ path: 'test-results/shots/recheck.png' });
  await side.getByRole('button', { name: 'Назначить проверку' }).click();
  await expect(side).toContainText('Решил');
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({ path: '/task-reports/r1/recheck', body: { note: 'Проверить стояк' } });
});

test('отчёт отключённого: начальник принимает и неполный', async ({ page }) => {
  const sent = await mockReports(page, false, { ...OFF, allowed: ['accept', 'reject', 'recheck'] });
  await page.getByRole('status').filter({ hasText: 'Отчёты с телефонов ждут' }).getByRole('button', { name: 'Показать' }).click();
  await page.getByRole('button', { name: 'Отчёт по №1406' }).click();
  const side = page.getByLabel('Отчёт работника');
  await side.getByRole('button', { name: 'Принять отчёт' }).click();
  await side.getByRole('button', { name: 'Принять отчёт' }).click();
  await expect(side).toContainText('Решил');
  expect(sent[0]).toMatchObject({ path: '/task-reports/r1/accept', body: {} });
});
