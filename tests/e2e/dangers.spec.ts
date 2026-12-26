import { expect, test, type Page } from '@playwright/test';
import { mockCore } from './mock';
import { danger, mockSignals, signal, type FakeSignal } from './mockSignals';

const report = (id: string, taskId: string, taskNumber: number, place: string | null) =>
  ({ id, taskId, taskNumber, place, source: 'call', firstAt: '2026-12-23T10:00:00.000Z', at: '2026-12-23T10:00:00.000Z' });
const gas = (id: string, place: string, reports: unknown[], over = {}) => ({ ...danger(id, 'gas', 'газ', [place]), reports, ...over }) as never;
type Call = { path: string; key: string | undefined; body: Record<string, unknown> };

/** Карточка заявки №1401. answer — что ответит ядро на «объединить» и «разделить»; по умолчанию выполняет. */
async function card(page: Page, list: FakeSignal[], act: () => { status: number; json: unknown }) {
  await mockCore(page);
  await mockSignals(page, list);
  const calls: Call[] = [];
  await page.route('**/api/dangers/**', (r) => {
    calls.push({ path: new URL(r.request().url()).pathname.split('/dangers/')[1]!, key: r.request().headers()['idempotency-key'], body: r.request().postDataJSON() });
    return r.fulfill(act());
  });
  await page.setViewportSize({ width: 1512, height: 1000 });
  await page.goto('/#/tasks/t1');
  await expect(page.locator('.card').getByText('№1401')).toBeVisible();
  return calls;
}
const box = (page: Page) => page.getByRole('group', { name: 'Одна опасность или разные' });
const two = () => [signal('a', { dangers: [gas('d1', 'подъезд 1', [report('r1', 't1', 1401, 'подъезд 1')])] }),
  signal('b', { subjectId: 'g2', taskId: 't2', taskNumber: 1402, acceptedBy: { id: 'c1', name: 'Сафин Р. Р.' }, state: 'accepted', dangers: [gas('d2', 'подвал', [report('r2', 't2', 1402, 'подвал')])] })];

test('объединить: видно обе опасности и заявки, ничего не отмечено, уходит то, что человек видел', async ({ page }) => {
  const list = two();
  const calls = await card(page, list, () => {
    // Прежний сигнал ядро закрывает не сразу: он ещё открыт, но уже пуст.
    Object.assign(list[0]!, { subjectId: 'g-old', dangers: [] });
    Object.assign(list[1]!, { subjectId: 'g', dangers: [gas('d2', 'подвал', [report('r1', 't1', 1401, 'подъезд 1'), report('r2', 't2', 1402, 'подвал')])] });
    return { status: 200, json: { items: list } };
  });
  await box(page).getByRole('button', { name: 'Объединить с другой' }).click();
  await expect(box(page).getByText('№1401')).toBeVisible();
  await expect(box(page).getByRole('radio')).toHaveCount(1);
  await expect(box(page).getByRole('radio')).not.toBeChecked();
  await box(page).getByLabel('Основание').fill('Газовая служба: одна утечка');
  await expect(box(page).getByRole('button', { name: 'Да, объединить' })).toBeDisabled();
  await box(page).getByRole('radio', { name: /№1402/ }).check();
  await expect(box(page).getByText('Места разные: подъезд 1 и подвал.')).toBeVisible();
  await expect(box(page).getByText(/сразу для заявок №1401, №1402/)).toBeVisible();
  await expect(box(page).getByText('Сигнал останется один, его ведёт Сафин Р. Р.')).toBeVisible();
  await box(page).getByRole('button', { name: 'Да, объединить' }).click();
  await expect(box(page).getByRole('status')).toHaveText('Объединено: теперь это одна опасность');
  await expect(page.getByText('Авария общая с заявкой №1402')).toBeVisible();
  await expect(box(page).getByRole('button', { name: 'Разделить' })).toBeVisible();
  expect(calls).toEqual([{ path: 'd1/merge', key: expect.any(String), body: { into: 'd2', version: 'd1-1', intoVersion: 'd2-1', reason: 'Газовая служба: одна утечка' } }]);
});

test('пока выбирали, другой сотрудник успел раньше: отказ словами, вопрос снят, повтор не уходит сам', async ({ page }) => {
  const list = two();
  const calls = await card(page, list, () => {
    list.splice(0, 1);
    return { status: 409, json: { code: 'danger_ended', message: 'Эта опасность уже закончилась. Обновите карточку' } };
  });
  await box(page).getByRole('button', { name: 'Объединить с другой' }).click();
  await box(page).getByRole('radio').check();
  await box(page).getByLabel('Основание').fill('Одна утечка');
  await box(page).getByRole('button', { name: 'Да, объединить' }).click();
  await expect(box(page).getByRole('alert')).toContainText('уже закончилась');
  await expect(box(page).getByRole('button', { name: 'Да, объединить' })).toHaveCount(0);
  expect(calls).toHaveLength(1);
});

test('состав второй опасности изменился, пока человек писал основание: выбор снимается', async ({ page }) => {
  const list = two();
  await page.clock.install();
  const calls = await card(page, list, () => ({ status: 200, json: { items: [] } }));
  await box(page).getByRole('button', { name: 'Объединить с другой' }).click();
  await page.clock.runFor(100);
  await box(page).getByRole('radio').check();
  await box(page).getByLabel('Основание').fill('Одна утечка');
  list[1]!.dangers = [gas('d2', 'подвал', [report('r2', 't2', 1402, 'подвал'), report('r3', 't5', 1405, 'двор')], { version: 'd2-2' })];
  await page.clock.runFor(11_000);
  await expect(box(page).getByRole('alert')).toContainText('выберите заново');
  await expect(box(page).getByRole('button', { name: 'Да, объединить' })).toBeDisabled();
  await expect(box(page).getByLabel('Основание')).toHaveValue('Одна утечка');
  expect(calls).toHaveLength(0);
});

test('разделить: не все обращения сразу, предупреждение о вызове; нет второго обращения — нет кнопки', async ({ page }) => {
  const list = [signal('a', { dangers: [gas('d1', 'подвал', [report('r1', 't1', 1401, 'подъезд 1'), report('r2', 't2', 1402, 'подвал')])] })];
  const calls = await card(page, list, () => {
    list[0]!.dangers = [gas('d1', 'подъезд 1', [report('r1', 't1', 1401, 'подъезд 1')])];
    return { status: 200, json: { items: list } };
  });
  await box(page).getByRole('button', { name: 'Разделить' }).click();
  const yes = box(page).getByRole('button', { name: 'Да, разделить' });
  await box(page).getByLabel('Основание').fill('В подвале своя утечка');
  await expect(yes).toBeDisabled();
  await box(page).getByRole('checkbox', { name: /№1401/ }).check();
  await box(page).getByRole('checkbox', { name: /№1402/ }).check();
  await expect(yes).toBeDisabled();
  await box(page).getByRole('checkbox', { name: /№1401/ }).uncheck();
  await expect(box(page).getByText(/сразу позовут всех/)).toBeVisible();
  await yes.click();
  await expect(box(page).getByRole('status')).toContainText('Разделено');
  await expect(box(page).getByRole('button', { name: 'Разделить' })).toHaveCount(0);
  expect(calls).toMatchObject([{ path: 'd1/split', body: { reports: ['r2'], version: 'd1-1', reason: 'В подвале своя утечка' } }]);
});

test('без права на аварию и для общего счёта обращений кнопок нет', async ({ page }) => {
  await card(page, [signal('a', { canConfirm: false, dangers: [gas('d1', 'подвал', [report('r1', 't1', 1401, null)])] })], () => ({ status: 200, json: {} }));
  await expect(page.getByText('Опасность: газ (подвал)')).toBeVisible();
  await expect(box(page)).toHaveCount(0);
});

test('«Авария устранена»: заявка уходит из аварий и дальше идёт обычной', async ({ page }) => {
  const m = await mockCore(page);
  await mockSignals(page, []);
  await page.setViewportSize({ width: 1512, height: 1000 });
  // Ядро: у первой заявки аварию устранили (пометки остались историей), у второй авария идёт.
  Object.assign(m.tasks.find((t) => t.id === 't1')!, { hazard: 'gas', emergencyGroup: 'g1', emergency: false, escalationLevel: 0, description: 'Пахнет газом' });
  let state = 'resolved';
  await page.route('**/api/tasks/t1/dangers', (r) => r.fulfill({ json: { items: [{ id: 'd1', kind: 'gas', title: 'газ', state, foundAt: '2026-12-23T10:00:00.000Z', at: '2026-12-23T10:00:00.000Z', places: ['кв. 31'],
    source: 'call', endedAt: state === 'active' ? null : new Date().toISOString(), endedBy: state === 'active' ? null : { id: 'c1', name: 'Сафин Р. Р.' }, basis: 'Перекрыли кран', mergedInto: null }] } }));
  await page.clock.install();
  await page.goto('/');
  await page.getByRole('tab', { name: /Аварии/ }).click();
  await expect(page.locator('tr[data-id="t2"]')).toBeVisible();
  await expect(page.locator('tr[data-id="t1"]')).toHaveCount(0);
  await page.getByRole('tab', { name: /^Все/ }).click();
  await expect(page.locator('tr[data-id="t1"]').getByText('Новая')).toBeVisible();
  await page.locator('tr[data-id="t1"]').click();
  const open = page.getByLabel('Карточка заявки');
  await expect(open.getByText('№1401')).toBeVisible();
  const ended = open.getByLabel('Чем закончилась авария');
  await expect(ended).toHaveText(/^Авария устранена: газ Сафин Р\. Р\., \d\d:\d\d$/);
  await expect(open.getByText('Возможная авария')).toHaveCount(0);
  // Опасность назвали снова: строка «устранена» уходит, заявка опять авария.
  state = 'active';
  Object.assign(m.tasks.find((t) => t.id === 't1')!, { emergency: true, version: 2 });
  await page.clock.runFor(31_000);
  await expect(open.getByText('Возможная авария').first()).toBeVisible();
  await expect(ended).toHaveCount(0);
});
