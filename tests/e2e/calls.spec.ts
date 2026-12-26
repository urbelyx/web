import { expect, test, type Page } from '@playwright/test';
import { mockAdmin } from './mockAdmin';
import { mockCalls } from './mockCalls';

const ALL = ['self.view', 'tasks.view', 'services.view', 'settings.manage'];

async function open(page: Page, tab?: string) {
  const m = await mockAdmin(page, ALL);
  await mockCalls(page, m);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/calls');
  if (tab) await page.getByRole('tab', { name: tab }).click();
  return m;
}

test('звонки СТЭК: виден только администратору', async ({ page }) => {
  await mockAdmin(page, ['tasks.view', 'services.view']);
  await page.goto('/');
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Заявки' })).toBeVisible();
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Звонки СТЭК' })).toHaveCount(0);
});

test('темы: новая тема получает вид работ, словарь уходит целиком и разбирает открытые', async ({ page }) => {
  const m = await open(page);
  await expect(page.getByText('ждут разбора: 2')).toBeVisible();
  await expect(page.getByRole('cell', { name: /Горячая вода/ })).toHaveCount(0);
  await page.getByLabel('Вид работ для темы Лифт').first().selectOption('w1');
  await page.getByRole('button', { name: 'Добавить' }).click();
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect.poll(() => m.calls.find((c) => c.method === 'PUT' && c.path === '/integration/topic-codes')?.body).toEqual({ items: [
    { connector: 'accounting', topicCode: 'ГВС', workTypeId: 'w1' }, { connector: 'accounting', topicCode: 'Лифт', workTypeId: 'w1' }] });
  await expect(page.getByText('Разобрано заявок: 2')).toBeVisible();
  await expect(page.getByText('Неизвестных тем нет')).toBeVisible();
});

test('кому передали: новый адресат без службы не сохраняется молча', async ({ page }) => {
  const m = await open(page, 'Кому передали');
  await page.getByLabel(/Новый адресат/).fill('ЖЭУ-1');
  await page.getByRole('button', { name: 'Добавить' }).click();
  await expect(page.getByText('выберите службу, иначе строка не сохранится')).toBeVisible();
  await page.getByLabel('Служба для адресата ЖЭУ-1').selectOption({ label: 'ЖЭУ № 1' });
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect.poll(() => m.calls.find((c) => c.method === 'PUT' && c.path === '/integration/route-codes')?.body).toEqual({ items: [
    { connector: 'accounting', routedTo: 'Аварийная', serviceId: 's2', priority: true },
    { connector: 'accounting', routedTo: 'ЖЭУ-1', serviceId: 's1', priority: false }] });
});

test('сокращения: порядок меняется, ошибка ядра видна словами, проверка текста', async ({ page }) => {
  const m = await open(page, 'Сокращения');
  await page.getByLabel('Текст, как пишет оператор').fill('теч. батар.');
  await page.getByRole('button', { name: 'Проверить' }).click();
  await expect(page.getByText('Уточнение:')).toContainText('Течь');
  await page.getByLabel('Опустить правило 1').click();
  await expect(page.getByLabel('Образец правила 1')).toHaveValue('нет г');
  await page.getByRole('button', { name: 'Добавить правило' }).click();
  await page.getByLabel('Образец правила 3').fill('(.*)+');
  await page.getByLabel('Уточнение правила 3').fill('Плохое');
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByRole('alert')).toContainText('Правило 3');
  await page.getByLabel('Образец правила 3').fill('кан');
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect.poll(() => m.calls.filter((c) => c.method === 'PUT').at(-1)?.body).toEqual({ items: [
    { pattern: 'нет г', label: 'Нет горячей воды', workTypeId: 'w1' }, { pattern: 'теч', label: 'Течь', workTypeId: null },
    { pattern: 'кан', label: 'Плохое', workTypeId: null }] });
});

test('правила: галочка и порог аварии уходят в ядро, неверное число не сохраняется', async ({ page }) => {
  const m = await open(page, 'Правила');
  await page.getByLabel('Обращений по одному дому').fill('1');
  await expect(page.getByText('Обращений: от 2 до 100.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Сохранить' })).toHaveCount(0);
  await page.getByLabel('Обращений по одному дому').fill('5');
  await page.getByLabel('Создавать такие заявки сразу закрытыми').check();
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect.poll(() => m.calls.find((c) => c.method === 'PATCH' && c.path === '/settings')?.body)
    .toEqual({ honorDispatcherClosed: true, emergencyThreshold: 5 });
});

test('словарь изменил другой, пока раздел открыт, — сохранение не затирает его правки', async ({ page }) => {
  const m = await open(page, 'Кому передали');
  // Сначала раздел открывается с прежним списком, и только потом его меняет другой.
  await expect(page.getByLabel('Служба для адресата Аварийная')).toBeVisible();
  await page.route('**/api/integration/route-codes', (route) => route.request().method() === 'GET'
    ? route.fulfill({ json: { items: [{ connector: 'accounting', routedTo: 'Электрослужба', serviceId: 's2', priority: true }] } })
    : route.fallback());
  await page.getByLabel(/Новый адресат/).fill('ЖЭУ-2');
  await page.getByRole('button', { name: 'Добавить' }).click();
  await page.getByLabel('Служба для адресата ЖЭУ-2').selectOption({ label: 'ЖЭУ № 1' });
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await expect(page.getByRole('alert')).toContainText('Список уже изменил другой сотрудник');
  expect(m.calls.some((c) => c.method === 'PUT')).toBe(false);
});
