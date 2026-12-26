import { QUIET_HOUSE } from './mock';
import type { Page, Route } from '@playwright/test';

// Выдуманное ядро для разделов «Сотрудники», «Календарь», «Службы и сроки». Имена и телефоны ненастоящие.
const offers = { count: 2, widenMinutes: 5, alertMinutes: 10, minShiftMinutes: 60, maxPending: 3 };
const esc = { notTakenMinutes: 30, directorAfterMinutes: 1440 };
const svc = (id: string, title: string, isDefault = false) => ({ id, orgId: 'o', title, deliveryMode: 'manual', isDefault, escalation: { ...esc }, offers: { ...offers }, createdAt: '2026-12-01T00:00:00Z' });
const person = (id: string, name: string, serviceId: string, hasLogin = true) => ({ id, orgId: 'o', name, phone: null, roles: ['worker'], active: true, hasLogin,
  memberships: [{ serviceId, position: 'worker' }], createdAt: '2026-12-01T00:00:00Z' });

export interface AdminMock { calls: { method: string; path: string; body: unknown }[] }

export async function mockAdmin(page: Page, grants: string[]): Promise<AdminMock> {
  const m: AdminMock = { calls: [] };
  const services = [svc('s0', 'Диспетчерская', true), svc('s1', 'ЖЭУ № 1'), svc('s2', 'Аварийная')];
  const people: (ReturnType<typeof person> & { lockedUntil?: string | null })[] = [{ ...person('p1', 'Петров А. С.', 's1'), lockedUntil: new Date(Date.now() + 10 * 60000).toISOString() }, person('p2', 'Хасанов Т. М.', 's1', false), person('p9', 'Иванова Е. П.', 's0')];
  const workTypes = [{ id: 'w1', orgId: 'o', code: 'hot', title: 'Нет горячей воды', dueMinutes: 4320, serviceId: null, notification: false, overHouse: false, specialties: [] as string[], universal: false, complexity: 2 }];
  const topics = [{ code: 'meter_readings', title: 'Как передать показания', hint: null, answer: null, buttons: [], status: 'draft', updatedAt: '2026-12-01T00:00:00Z' }];
  const links = [{ houseId: 'h1', serviceId: 's1' }, { houseId: 'h9', serviceId: 's1' }];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const shifts = [{ id: 'd1', serviceId: 's1', personId: 'p1', startsAt: today.toISOString(), endsAt: new Date(today.getTime() + 24 * 3600_000 - 60_000).toISOString() }];
  await page.addInitScript(() => localStorage.setItem('urbelyx.session', JSON.stringify({ token: 'x', expiresAt: '2999-01-01T00:00:00Z', mustChangePassword: false })));
  await page.route('**/api/**', async (route: Route) => {
    const path = new URL(route.request().url()).pathname.replace(/^\/api/, '');
    const method = route.request().method();
    const body = route.request().postDataJSON?.() ?? null;
    m.calls.push({ method, path, body });
    const json = (b: unknown, status = 200) => route.fulfill({ status, json: b });
    if (path === '/me') return json({ userId: 'u', orgId: 'o', name: 'Проверка Админ', roles: ['admin'], grants: grants.map((p) => ({ permission: p, scope: 'org' })) });
    if (path === '/services' && method === 'GET') return json({ items: services });
    if (path === '/people' && method === 'GET') return json({ items: people });
    if (path === '/services' && method === 'POST') { const x = { ...svc(`s${services.length}`, body.title), ...body }; services.push(x); return json(x, 201); }
    if (path === '/work-types' && method === 'POST') { const x = { id: `w${workTypes.length + 1}`, orgId: 'o', serviceId: null, notification: false, overHouse: false, specialties: [], universal: false, complexity: 2, ...body }; workTypes.push(x); return json(x, 201); }
    if (path === '/work-types') return json({ items: workTypes });
    if (path === '/people' && method === 'POST') { const p = { ...person(`p${people.length + 1}`, body.name, ''), ...body, hasLogin: false }; people.push(p); return json(p, 201); }
    if (/^\/people\/p\d+\/lock$/.test(path)) { people.find((p) => path.includes(`/${p.id}/`))!.lockedUntil = null; return route.fulfill({ status: 204 }); }
    if (/^\/people\/p\d+\/credentials$/.test(path)) { people.find((p) => path.includes(`/${p.id}/`))!.hasLogin = true; return route.fulfill({ status: 204 }); }
    if (/^\/people\/p\d+$/.test(path)) { Object.assign(people.find((p) => path.endsWith(p.id))!, body); return json({}); }
    if (/^\/services\/s\d+\/duty$/.test(path)) {
      if (method === 'POST') { shifts.push({ id: `d${shifts.length + 1}`, serviceId: path.split('/')[2]!, ...body }); return json({}, 201); }
      return json({ items: shifts.filter((s) => path.includes(`/${s.serviceId}/`)) });
    }
    if (/^\/services\/s\d+\/duty\/d\d+$/.test(path)) { shifts.splice(shifts.findIndex((s) => path.endsWith(s.id)), 1); return route.fulfill({ status: 204 }); }
    if (/^\/services\/s\d+\/responsible$/.test(path)) return json({ chiefs: [], deputies: [], acceptors: [{ personId: 'c1', personName: 'Начальников П. П.', available: true, reason: null }] });
    if (/^\/services\/s\d+$/.test(path)) { Object.assign(services.find((s) => path.endsWith(s.id))!, body); return json({}); }
    if (/^\/work-types\/w\d+$/.test(path)) { Object.assign(workTypes.find((w) => path.endsWith(w.id))!, body); return json({}); }
    if (path === '/houses') return json({ items: [{ id: 'h1', addressText: 'ул. Учебная, 1', active: true, entrances: 4, floors: 5 }, { id: 'h2', addressText: 'ул. Учебная, 2', active: true }] });
    if (path === '/houses/services' && method === 'GET') return json({ items: links });
    if (path === '/houses/services') { links.splice(0, links.length, ...body.items); return route.fulfill({ status: 204 }); }
    if (path === '/auth/password') return body.currentPassword === 'старый-пароль' ? route.fulfill({ status: 204 }) : json({ code: 'wrong_password', message: 'Текущий пароль указан неверно' }, 400);
    if (path === '/reference/topics') return json({ items: topics });
    if (path.startsWith('/reference/topics/')) { Object.assign(topics[0]!, body, { updatedAt: new Date().toISOString() }); return json(topics[0]); }
    if (path.endsWith('/now')) return json(QUIET_HOUSE);
    if (path === '/resident-messages/unparsed') return json({ items: [], waiting: { count: 0, oldestAt: null } });
    return json({ items: [], total: 0 });
  });
  return m;
}
