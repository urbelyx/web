import { expect, test } from '@playwright/test';
import { mockCore } from './mock';

test('страница входа: QR и ссылка на сайт скачивания приложения; на телефоне — кнопка «Скачать приложение»', async ({ page }) => {
  await mockCore(page, { signedIn: false });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await expect(page.getByRole('img', { name: /скачивания приложения/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'edge.sky-guide.ru' })).toHaveAttribute('href', 'https://edge.sky-guide.ru/');
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(page.getByRole('link', { name: 'Скачать приложение' })).toHaveAttribute('href', 'https://edge.sky-guide.ru/');
});
