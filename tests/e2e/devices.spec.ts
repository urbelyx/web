import { expect, test } from '@playwright/test';
import { mockAdmin } from './mockAdmin';

const D = (id: string, state: 'pending' | 'approved') => ({ id, personId: 'p1', personName: 'Петров А. С.', name: id === 'd1' ? 'Samsung A52' : 'Redmi 9', state, createdAt: '2026-12-20T05:00:00Z', lastSeenAt: null });

test('новый телефон сотрудника: подтвердить над списком, отвязать старый в карточке', async ({ page }) => {
  const m = await mockAdmin(page, ['self.view', 'tasks.view', 'people.view', 'people.manage']);
  const list = [D('d1', 'pending'), D('d2', 'approved')];
  await page.route(/\/api\/people\/(devices|p1\/devices)/, (route) => {
    const r = route.request();
    const path = new URL(r.url()).pathname.replace(/^\/api/, '');
    m.calls.push({ method: r.method(), path, body: null });
    if (path.endsWith('/approve')) { list[0]!.state = 'approved'; return route.fulfill({ status: 204 }); }
    if (r.method() === 'DELETE') { list.splice(list.findIndex((x) => path.endsWith(x.id)), 1); return route.fulfill({ status: 204 }); }
    if (path === '/people/devices') return route.fulfill({ json: { items: list.filter((x) => x.state === 'pending') } });
    return route.fulfill({ json: { items: list } });
  });
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/#/people');
  await expect(page.getByRole('heading', { name: /Телефоны ждут подтверждения/ })).toBeVisible();
  await expect(page.getByText('Samsung A52')).toBeVisible();
  await page.getByRole('button', { name: 'Подтвердить' }).click();
  await expect.poll(() => m.calls.some((c) => c.path === '/people/p1/devices/d1/approve')).toBe(true);
  await expect(page.getByRole('heading', { name: /Телефоны ждут подтверждения/ })).toBeHidden();
  await page.getByText('Петров А. С.').first().click();
  const card = page.getByRole('complementary', { name: 'Карточка сотрудника' });
  await expect(card.getByText('Redmi 9')).toBeVisible();
  await card.getByRole('button', { name: 'Отвязать' }).last().click();
  await card.getByRole('button', { name: 'Да, отвязать' }).click();
  await expect.poll(() => m.calls.some((c) => c.method === 'DELETE' && c.path === '/people/p1/devices/d2')).toBe(true);
  await expect(card.getByText('Redmi 9')).toBeHidden();
});
