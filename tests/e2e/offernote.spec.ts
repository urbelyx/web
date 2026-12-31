import { expect, test, type Page } from '@playwright/test';
import { mockCore } from './mock';

// Слова диспетчера, которые работник видит до принятия заявки. Данные выдуманные.
const card = (page: Page) => page.getByLabel('Карточка заявки');

test('написать работнику: отказ на телефон объяснён, текст виден в карточке', async ({ page }) => {
  const m = await mockCore(page);
  const one = m.tasks.find((x) => x.status === 'new' && !x.emergency)! as unknown as Record<string, unknown>;
  await page.route(`**/api/tasks/${String(one.id)}/offer-note`, (route) => {
    const { note } = route.request().postDataJSON() as { note: string };
    if (/\d{5}/.test(note)) return route.fulfill({ status: 400, json: { code: 'private_in_note', message: 'Уберите телефон и квартиру: этот текст видят и те, кто заявку ещё не принял' } });
    Object.assign(one, { offerNote: note, version: Number(one.version) + 1 });
    return route.fulfill({ json: one });
  });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/');
  await page.getByRole('tab', { name: /^Все/ }).click();
  await page.locator(`tr[data-id="${String(one.id)}"]`).click();
  await card(page).getByRole('button', { name: 'Написать, что сделать' }).click();
  await card(page).getByLabel('Кратко для работника').fill('Позвонить 23456');
  await card(page).getByRole('button', { name: 'Сохранить' }).click();
  await expect(card(page).getByRole('alert')).toContainText('Уберите телефон и квартиру');
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-note.png` });
  await card(page).getByLabel('Кратко для работника').fill('Капает кран, нужна прокладка');
  await card(page).getByRole('button', { name: 'Сохранить' }).click();
  await expect(card(page).getByText('Работнику до принятия: Капает кран, нужна прокладка')).toBeVisible();
});

test('новая заявка: краткие слова уходят отдельно от слов жителя', async ({ page }) => {
  await mockCore(page);
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Новая заявка' }).click();
  const form = page.getByLabel('Новая заявка');
  await form.getByLabel(/Кратко для работника/).fill('Взять муфту');
  await expect(form.getByText(/Не пишите имя, телефон и квартиру/)).toBeVisible();
  if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-new.png` });
});
