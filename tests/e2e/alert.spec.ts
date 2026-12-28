import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { mockCore } from './mock';
import { mockSignals, signal, type FakeSignal } from './mockSignals';

/** Панель свёрнута, а звук и уведомления только записываются: __beeps, __notes. */
const listen = (page: Page, permission: 'default' | 'granted') => page.addInitScript((given) => {
    const w = window as unknown as Record<string, unknown>;
    w.__beeps = 0; w.__notes = [];
    class FakeNote { static permission: string = given; static async requestPermission() { FakeNote.permission = 'granted'; return 'granted'; }
      onclick: (() => void) | null = null; constructor(title: string, o: { body: string }) { (w.__notes as unknown[]).push(`${title} | ${o.body}`); } close() {} }
    class FakeAudio { state = 'running'; currentTime = 0; destination = {}; resume() { return Promise.resolve(); }
      createOscillator() { w.__beeps = (w.__beeps as number) + 1; return { frequency: {}, connect: (x: unknown) => x, start() {}, stop() {} }; }
      createGain() { const g = { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (x: unknown) => x }; return g; } }
    w.Notification = FakeNote; w.AudioContext = FakeAudio;
    Object.defineProperty(document, 'hidden', { get: () => true });
}, permission);
const notes = (page: Page) => page.evaluate(() => (window as unknown as { __notes: string[] }).__notes);
const beeps = (page: Page) => page.evaluate(() => (window as unknown as { __beeps: number }).__beeps);

// Звук и уведомление браузера о новой заявке, которая ждёт диспетчера.
test('новая заявка «нужен человек»: звук и уведомление, старые не озвучиваются', async ({ page }) => {
  await listen(page, 'default');
  await page.clock.install();
  const m = await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await expect(page.getByRole('tab', { name: /Нужен человек/ })).toBeVisible();
  // Вкладки видны раньше списка. Новой считается заявка, которой не было в первом ответе, — его и ждём.
  await expect(page.locator('tbody tr').filter({ hasText: 'ул. Учебная' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Разрешить уведомления' }).click();
  await expect(page.getByRole('button', { name: 'Разрешить уведомления' })).toBeHidden();
  const before = await beeps(page);
  expect(await notes(page)).toEqual([]);
  m.tasks.push({ ...m.tasks[2]!, id: 't77', number: 1477, needsAttention: true, attentionReason: 'no_one_on_duty', address: { text: 'ул. Учебная, 5', houseId: 'h5', premise: 'кв. 1', entrance: null } });
  await page.clock.runFor(21_000);
  await expect.poll(() => notes(page)).toEqual(['Urbelyx: заявка ждёт диспетчера | №1477, ул. Учебная, 5']);
  expect(await beeps(page)).toBeGreaterThan(before);
});

// Панель открыта, а сигналы в неё больше не приходят: тишина не должна означать «аварий нет».
test('сервер не отвечает: полоса на любом экране, звук и уведомление, напоминание через пять минут; ответил — всё пропало', async ({ page }) => {
  await listen(page, 'granted');
  await page.clock.install({ time: new Date('2026-12-24T14:05:00+05:00') });
  await mockCore(page);
  await mockSignals(page, []);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/help'); // здесь сама страница у сервера ничего не спрашивает
  await expect(page.getByRole('link', { name: 'Как работать' })).toHaveAttribute('aria-current', 'page');
  const strip = page.getByRole('alert').filter({ hasText: 'Сервер не отвечает' });
  await page.clock.runFor(31_000);
  await expect(strip).toHaveCount(0);
  const cut = (r: { abort: () => Promise<void> }) => r.abort();
  await page.route('**/api/**', cut);
  await page.clock.runFor(75_000);
  await expect(strip).toHaveText(/^Сервер не отвечает с 14:0[56]\. Новые заявки и сигналы об авариях сюда не приходят\.$/);
  await page.screenshot({ path: 'test-results/shots/silent.png' });
  expect(await notes(page)).toHaveLength(1);
  expect((await notes(page))[0]).toContain('Urbelyx: сигналы не приходят | Сервер не отвечает');
  expect(await beeps(page)).toBeGreaterThan(0);
  await page.clock.runFor(301_000);
  await expect.poll(() => notes(page)).toHaveLength(2);
  await page.unroute('**/api/**', cut);
  await page.clock.runFor(11_000);
  await expect(strip).toHaveCount(0);
});

// Таймеры свёрнутой вкладки браузер через пять минут будит раз в минуту (проверено на Chromium 159); здесь — сразу.
// Правила безопасности те же, что на сервере: панель считает время в отдельном потоке, и он обязан под ними работать.
test('панель давно свёрнута: сигнал об аварии приходит вовремя, а не через минуту', async ({ page }) => {
  await listen(page, 'granted');
  await page.addInitScript(() => {
    const real = window.setInterval.bind(window);
    window.setInterval = ((f: () => void, ms: number) => real(f, Math.max(ms, 60_000))) as typeof window.setInterval;
  });
  await mockCore(page);
  const list: FakeSignal[] = [];
  await mockSignals(page, list);
  const rules = /Content-Security-Policy "([^"]+)"/.exec(readFileSync('deploy/Caddyfile', 'utf8'))![1]!;
  await page.route('http://127.0.0.1:5199/', async (r) => {
    const response = await r.fetch();
    await r.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': rules } });
  });
  const first = page.waitForResponse((r) => r.url().includes('/api/signals?scope=mine'));
  await page.goto('/#/help');
  await first;
  list.push(signal('s1'));
  await expect.poll(() => notes(page), { timeout: 15_000 }).toHaveLength(1);
  expect((await notes(page))[0]).toContain('ул. Учебная, 12');
});

test('вход закончился посреди смены: звук, уведомление и объяснение на странице входа; после «Выйти» — тихо', async ({ page }) => {
  await listen(page, 'granted');
  await page.clock.install();
  await mockCore(page);
  await mockSignals(page, []);
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Выйти' })).toBeVisible();
  const over = (r: { fulfill: (o: { status: number; json: unknown }) => Promise<void> }) => r.fulfill({ status: 401, json: { code: 'unauthorized', message: 'Войдите снова' } });
  await page.route('**/api/signals**', over);
  await page.clock.runFor(11_000);
  await expect(page.getByRole('alert')).toHaveText('Вход закончился. Пока вы не войдёте снова, сигналы об авариях сюда не приходят.');
  await expect.poll(() => notes(page)).toEqual(['Urbelyx: сигналы не приходят | Вход закончился. Войдите снова, иначе об авариях здесь не узнать.']);
  await page.clock.runFor(301_000);
  await expect.poll(() => notes(page)).toHaveLength(2);
  await page.unroute('**/api/signals**', over);
  await page.getByLabel('Логин').fill('disp');
  await page.getByLabel('Пароль').fill('пароль-для-проверки');
  await page.getByRole('button', { name: 'Войти' }).click();
  await page.getByRole('button', { name: 'Выйти' }).click();
  await expect(page.getByRole('heading', { name: 'Вход в панель' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.clock.runFor(301_000);
  expect(await notes(page)).toHaveLength(2);
});
