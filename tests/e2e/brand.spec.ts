import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { mockCore } from './mock';
import { mockAdmin } from './mockAdmin';

// Название задаёт сервер (infra: BRAND_NAME). Здесь подставляем его в страницу так, как это делает caddy.
const SLOT = /\{\{env `BRAND_NAME`[^}]*\}\}/g;
const rights = JSON.parse(readFileSync(new URL('../../contract/rights.json', import.meta.url), 'utf8')) as { permissions: { code: string }[] };

async function branded(page: Page) {
  await page.route(/127\.0\.0\.1:5199\/$/, async (route) => {
    const answer = await route.fetch();
    const html = await answer.text();
    expect(html.match(SLOT)).toHaveLength(2);
    return route.fulfill({ response: answer, body: html.replace(SLOT, 'Ядро') });
  });
}

/** Всё, что человек увидит, наведёт мышью или услышит от программы чтения с экрана. */
const seen = (page: Page) => page.evaluate(() => [document.title, document.body.innerText,
  ...[...document.querySelectorAll('[alt],[title],[aria-label]')].flatMap((x) => ['alt', 'title', 'aria-label'].map((a) => x.getAttribute(a) ?? ''))].join('\n'));
const drawn = (page: Page) => expect.poll(() => page.locator('.logo img:visible').evaluate((x) => (x as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);

test('без настройки сервера: Urbelyx и свой рисунок, заготовка из страницы людям не видна', async ({ page }) => {
  await mockCore(page, { signedIn: false });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await expect(page).toHaveTitle('Urbelyx');
  await expect(page.getByRole('img', { name: 'Urbelyx', exact: true })).toBeVisible();
  await drawn(page);
  await expect(page.getByText('Приложение «Urbelyx» для телефона')).toBeVisible();
  expect(await seen(page)).not.toContain('{{');
  await page.screenshot({ path: 'test-results/shots/brand-login.png' });
});

test('с названием «Ядро»: вход, меню и разделы говорят только о нём', async ({ page }) => {
  await branded(page);
  await mockCore(page);
  await mockAdmin(page, rights.permissions.map((p) => p.code));
  await page.setViewportSize({ width: 1680, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('img', { name: 'Ядро', exact: true })).toHaveCount(1);
  await drawn(page);
  await page.getByTitle('Свернуть меню').click();
  await expect(page.locator('.logo .mark')).toBeVisible();
  await expect(page.locator('.logo .full')).toBeHidden();
  await drawn(page);
  const links = await page.locator('.nav a').evaluateAll((all) => all.map((a) => a.getAttribute('href')!));
  expect(links.length).toBeGreaterThan(10);
  for (const at of [...links, '#/profile']) {
    await page.goto(`/${at}`);
    await expect(page.locator('.pane .content, .pane .body, .pane table').first(), at).toBeVisible();
    expect(await seen(page), at).not.toMatch(/Urbelyx|\{\{/);
  }
  await page.goto('/#/tasks');
  await expect(page).toHaveTitle(/Заявки — Ядро$/);
  await page.goto('/#/help');
  await expect(page.getByText('то же в приложении «Ядро»')).toBeVisible();
  await page.getByRole('button', { name: 'Выйти' }).click();
  await expect(page.getByText('Приложение «Ядро» для телефона')).toBeVisible();
  await drawn(page);
  expect(await seen(page)).not.toMatch(/Urbelyx|\{\{/);
});
