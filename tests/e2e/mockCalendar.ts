import type { Page, Route } from '@playwright/test';
import { mockAdmin } from './mockAdmin';

// Выдуманный график на декабрь 2026, «сейчас» — среда 16 декабря, полдень. Время местное, как в playwright.config.
export const at = (s: string) => new Date(`2026-${s}+05:00`).toISOString();
export const NOW = at('12-16T12:00');
export const ALL = ['self.view', 'tasks.view', 'tasks.assign', 'people.view', 'services.view', 'duty.manage'];
const shift = (id: string, personId: string, serviceId: string, a: string, b: string) => ({ id, personId, serviceId, startsAt: at(a), endsAt: at(b) });

export async function mockCalendar(page: Page, grants = ALL) {
  const m = await mockAdmin(page, grants);
  const shifts = [shift('d1', 'p1', 's1', '12-16T08:00', '12-16T20:00'), shift('d2', 'p1', 's1', '12-18T20:00', '12-19T08:00'), shift('d3', 'p9', 's0', '12-16T08:00', '12-16T20:00')];
  const away = [{ id: 'a1', personId: 'p2', personName: 'Хасанов Т. М.', kind: 'sick', startsAt: at('12-14T00:00'), endsAt: at('12-19T00:00'), createdBy: null, createdAt: NOW }];
  const names: Record<string, string> = { p1: 'Петров А. С.', p2: 'Хасанов Т. М.', p9: 'Иванова Е. П.' };
  const state = { ...m, shifts, away, held: [] as unknown[] };
  const seen = (route: Route) => {
    const r = route.request();
    const body = r.postDataJSON?.() ?? null;
    m.calls.push({ method: r.method(), path: new URL(r.url()).pathname.replace(/^\/api/, ''), body });
    return { method: r.method(), body, id: new URL(r.url()).pathname.split('/').at(-1)! };
  };
  await page.route('**/api/services/*/duty**', (route) => {
    const { method, body, id } = seen(route);
    const svc = new URL(route.request().url()).pathname.split('/')[3]!;
    if (method === 'POST') { shifts.push({ id: `d${shifts.length + 1}`, serviceId: svc, ...body }); return route.fulfill({ status: 201, json: {} }); }
    if (method === 'DELETE') { shifts.splice(shifts.findIndex((s) => s.id === id), 1); return route.fulfill({ status: 204 }); }
    return route.fulfill({ json: { items: shifts.filter((s) => s.serviceId === svc) } });
  });
  // Как в ядре: точно такая же смена не ставится второй раз; начавшиеся не убираются.
  await page.route('**/api/services/*/duty/plan', (route) => {
    const { body } = seen(route);
    const svc = new URL(route.request().url()).pathname.split('/')[3]!;
    const fresh = (body.shifts as { startsAt: string; endsAt: string }[]).filter((x) => !shifts.some((s) => s.personId === body.personId && s.startsAt === x.startsAt && s.endsAt === x.endsAt));
    fresh.forEach((x) => shifts.push({ id: `d${shifts.length + 1}`, serviceId: svc, personId: body.personId, ...x }));
    return route.fulfill({ json: { created: fresh.length, same: body.shifts.length - fresh.length, busy: 0, away: 0 } });
  });
  await page.route('**/api/services/*/duty/plan/remove', (route) => {
    const { body } = seen(route);
    const gone = shifts.filter((s) => body.shiftIds.includes(s.id) && s.personId === body.personId && s.startsAt > NOW);
    gone.forEach((s) => shifts.splice(shifts.indexOf(s), 1));
    return route.fulfill({ json: { removed: gone.length, started: 0 } });
  });
  await page.route('**/api/absences**', (route) => {
    const { method, body, id } = seen(route);
    if (method === 'POST') { const a = { ...body, id: `a${away.length + 1}`, personName: names[body.personId], createdBy: null, createdAt: NOW }; away.push(a); return route.fulfill({ status: 201, json: a }); }
    if (method === 'GET') return route.fulfill({ json: { items: grants.includes('duty.manage') ? away : away.map((a) => ({ ...a, kind: undefined })) } }); // Как в ядре: причину видит тот, кто ведёт график.
    const a = away.find((x) => x.id === id)!;
    if (method === 'DELETE') { away.splice(away.indexOf(a), 1); return route.fulfill({ status: 204 }); }
    // Как в ядре: повтор того же срока — успех, чужая правка — 409.
    if (a.endsAt !== body.endsAt && a.endsAt !== body.expectedEndsAt) return route.fulfill({ status: 409, json: { code: 'stale_version', message: 'Срок уже изменили' } });
    a.endsAt = body.endsAt;
    return route.fulfill({ json: a });
  });
  await page.route(/\/api\/tasks\?.*assigneeId=/, (route) => route.fulfill({ json: { nextCursor: null, items: state.held } }));
  await page.clock.setFixedTime(NOW);
  await page.setViewportSize({ width: 1366, height: 768 });
  return state;
}
