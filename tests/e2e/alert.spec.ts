import { expect, test } from '@playwright/test';
import { mockCore } from './mock';

// Звук и уведомление браузера о новой заявке, которая ждёт диспетчера.
test('новая заявка «нужен человек»: звук и уведомление, старые не озвучиваются', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    w.__beeps = 0; w.__notes = [];
    class FakeNote { static permission = 'default'; static async requestPermission() { FakeNote.permission = 'granted'; return 'granted'; }
      onclick: (() => void) | null = null; constructor(title: string, o: { body: string }) { (w.__notes as unknown[]).push(`${title} | ${o.body}`); } close() {} }
    class FakeAudio { state = 'running'; currentTime = 0; destination = {}; resume() { return Promise.resolve(); }
      createOscillator() { w.__beeps = (w.__beeps as number) + 1; return { frequency: {}, connect: (x: unknown) => x, start() {}, stop() {} }; }
      createGain() { const g = { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (x: unknown) => x }; return g; } }
    w.Notification = FakeNote; w.AudioContext = FakeAudio;
    Object.defineProperty(document, 'hidden', { get: () => true });
  });
  await page.clock.install();
  const m = await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await expect(page.getByRole('tab', { name: /Нужен человек/ })).toBeVisible();
  // Вкладки видны раньше списка. Новой считается заявка, которой не было в первом ответе, — его и ждём.
  await expect(page.locator('tbody tr').filter({ hasText: 'ул. Учебная' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Разрешить уведомления' }).click();
  await expect(page.getByRole('button', { name: 'Разрешить уведомления' })).toBeHidden();
  const before = await page.evaluate(() => (window as unknown as { __beeps: number }).__beeps);
  expect(await page.evaluate(() => (window as unknown as { __notes: string[] }).__notes)).toEqual([]);
  m.tasks.push({ ...m.tasks[2]!, id: 't77', number: 1477, needsAttention: true, attentionReason: 'no_one_on_duty', address: { text: 'ул. Учебная, 5', houseId: 'h5', premise: 'кв. 1', entrance: null } });
  await page.clock.runFor(21_000);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __notes: string[] }).__notes)).toEqual(['Urbelyx: заявка ждёт диспетчера | №1477, ул. Учебная, 5']);
  expect(await page.evaluate(() => (window as unknown as { __beeps: number }).__beeps)).toBeGreaterThan(before);
});
