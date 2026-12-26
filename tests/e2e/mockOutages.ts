import { QUIET_HOUSE } from './mock';
import type { Page, Route } from '@playwright/test';

// Выдуманное ядро для «Отключений»: формы из договора 0.42, адреса и имена ненастоящие.
const at = (min: number) => new Date(Date.now() + min * 60_000).toISOString();
const who = { personId: 'p1', name: 'Петров А. С.', at: at(-90) };
const ALL = { edit: false, supplement: true, confirm: false, terms: true, restore: true, cancel: true };
const place = (id: string, n: number, part = 'house', name: string | null = null) => ({ id, houseId: `h${n}`, addressText: `ул. Учебная, ${n}`, part, name, confirmed: true, restoredAt: null as string | null });
function outage(id: string, over: Record<string, unknown>) {
  return { id, version: 2, resource: 'cold_water', kind: 'emergency', state: 'confirmed', reason: 'Порыв на вводе', source: { kind: 'dispatcher', note: null }, serviceId: 's1', serviceName: 'ЖЭУ № 1',
    plannedStartAt: null, actualStartAt: at(-90), plannedEndAt: at(120), actualEndAt: null, active: true, overdue: false, places: [place('a', 1)], reports: { check: 0, linked: 0 },
    registered: who, confirmed: who, finished: null, cancelReason: null, noticeId: null, can: ALL, ...over };
}
type O = ReturnType<typeof outage>;
const task = (id: string, number: number, flat: string) => ({ id, number, orgId: 'o', title: 'Нет воды', description: 'нет холодной воды', workTypeId: null, serviceId: 's1', status: 'new', assigneeId: null, needsAttention: true,
  attentionReason: 'outage_check', quiet: false, version: 1, address: { text: 'ул. Учебная, 1', houseId: 'h1', premise: flat, entrance: null }, applicantPhone: null, source: { kind: 'call', externalId: null },
  residentWaiting: false, receivedAt: at(-20), createdAt: at(-20), dueAt: at(300), escalationLevel: 0, resolution: null, outage: { id: 'o1', link: 'check' } });

export interface OutageMock { calls: { method: string; path: string; body: Record<string, unknown> | null }[]; outages: O[];
  /** Чем ядро отвечает на связь обращения: пусто — связано. */
  refuse: Record<string, { code: string; message: string }>;
  /** Житель дописал к заявке: версия выросла, стоит отметка. */
  wrote: (id: string) => void;
}
const DISPATCHER = ['tasks.view', 'tasks.assign', 'tasks.resolve', 'tasks.cancel', 'people.view', 'services.view', 'outages.view', 'outages.register', 'outages.confirm', 'outages.close'];

function change(o: O, action: string, body: Record<string, unknown>): [unknown, number] {
  if (body.expectedVersion !== undefined && body.expectedVersion !== o.version) return [{ code: 'stale_version', message: 'Запись уже изменили' }, 409];
  o.version += 1;
  if (action === 'confirm') Object.assign(o, { state: 'confirmed', active: true, can: ALL });
  if (action === 'terms') Object.assign(o, body, { overdue: false });
  if (action === 'restore' && !body.places) Object.assign(o, { state: 'finished', active: false, actualEndAt: body.restoredAt, can: { ...ALL, supplement: false, terms: false, restore: false, cancel: false } });
  if (action === 'restore' && body.places) for (const p of o.places) if ((body.places as { houseId: string }[]).some((x) => x.houseId === p.houseId)) p.restoredAt = at(0);
  if (action === 'places') o.places.push(...(body.places as { houseId: string }[]).map((p, i) => ({ ...place(`n${i}`, Number(p.houseId.slice(1))), confirmed: false })));
  return [o, 200];
}

// Справочники и сообщения СТЭК: от действий не меняются.
function directory(path: string, grants: string[]): unknown {
  if (path.endsWith('/now')) return QUIET_HOUSE;
  if (path === '/me') return ({ userId: 'u', orgId: 'o', name: 'Иванова Елена', roles: ['dispatcher'], grants: grants.map((p) => ({ permission: p, scope: 'org' })) });
  if (path === '/services') return ({ items: [{ id: 's1', title: 'ЖЭУ № 1' }, { id: 's2', title: 'Электрослужба' }] });
  if (path === '/people') return ({ items: [{ id: 'p1', name: 'Петров А. С.', active: true, memberships: [], roles: ['chief'] }] });
  if (path === '/houses') return ({ items: [{ id: 'h1', addressText: 'ул. Учебная, 1', active: true }, { id: 'h4', addressText: 'ул. Учебная, 4', active: true }] });
  if (path === '/notices') return ({ items: [{ id: 'n1', houseId: 'h4', addressText: 'ул. Учебная, 4', title: 'Плановые работы', text: 'Плановое отключение горячей воды с 9 до 17', status: 'draft', source: { kind: 'call', externalId: null }, receivedAt: at(-60), untilAt: null, outageId: null, createdAt: at(-60) },
    { id: 'n2', houseId: 'h5', addressText: 'ул. Учебная, 5', title: 'Уже оформлено', text: null, status: 'draft', source: { kind: 'call', externalId: null }, receivedAt: at(-60), untilAt: null, outageId: 'o3', createdAt: at(-60) }] });
  if (/^\/houses\/h\d+\/standing$/.test(path)) return ({ kind: 'own', source: 'records', serviceId: 's1', partner: null, serving: [], records: [], history: [] });
  return undefined;
}

/** Что ядро пропустит: причина снимает только reason_needed. */
function sorted(m: OutageMock, waiting: { id: string; version: number }[], { taskIds, note, expectedVersion }: { taskIds: string[]; note?: string; expectedVersion?: number }) {
  const stale = waiting.find((t) => t.id === taskIds[0] && expectedVersion !== undefined && expectedVersion !== t.version);
  if (stale) return { taskIds, skipped: taskIds, ids: [] as string[], stale: { code: 'stale_version', message: 'Заявка изменилась' } };
  const skipped = taskIds.filter((id) => m.refuse[id] && !(m.refuse[id].code === 'reason_needed' && note));
  return { taskIds, skipped, ids: taskIds.filter((id) => !skipped.includes(id)), stale: null };
}

export async function mockOutages(page: Page, grants = DISPATCHER): Promise<OutageMock> {
  const m: OutageMock = { calls: [], refuse: {}, wrote: (id) => { waiting = waiting.map((t) => (t.id === id ? { ...t, version: t.version + 1, residentWaiting: true } : t)); }, outages: [
    outage('o1', { places: [place('a', 1), place('b', 2, 'entrance', '3')], reports: { check: 3, linked: 2 } }),
    outage('o2', { resource: 'heating', reason: 'Замена задвижки', plannedEndAt: at(-30), overdue: true, places: [place('c', 3)] }),
    outage('o3', { state: 'draft', active: false, kind: 'planned', resource: 'electricity', reason: 'Работы на подстанции', plannedStartAt: at(1000), actualStartAt: null, plannedEndAt: null, confirmed: null, can: { ...ALL, edit: true, confirm: true, terms: false, restore: false } }),
  ] };
  let waiting = [task('t1', 1501, '4'), task('t2', 1502, '9'), task('t3', 1503, '12')];
  const given: Record<string, unknown>[] = [];
  const inView = (v: string | null) => m.outages.filter((o) => (v === 'active' ? o.active : v === 'pending' ? o.state === 'draft' || o.places.some((p) => !p.confirmed) : v === 'finished' ? o.state === 'finished' : false));
  await page.addInitScript(() => localStorage.setItem('urbelyx.session', JSON.stringify({ token: 'x', expiresAt: '2999-01-01T00:00:00Z', mustChangePassword: false })));
  await page.route('**/api/**', async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^\/api/, '');
    const method = route.request().method();
    const body = route.request().postDataJSON?.() ?? null;
    m.calls.push({ method, path, body });
    const json = (b: unknown, status = 200) => route.fulfill({ status, json: b });
    const fixed = directory(path, grants);
    if (fixed) return json(fixed);
    if (path === '/outages' && method === 'GET') return json({ items: inView(url.searchParams.get('view')), nextCursor: null, counts: { active: inView('active').length, pending: inView('pending').length, planned: 0, overdue: 1 } });
    if (path === '/outages') {
      const b = body as { places: { houseId: string }[] };
      if (b.places.some((p) => p.houseId === 'h1')) return json({ code: 'outage_exists', message: 'Такое отключение уже зарегистрировано', existing: [m.outages[0]] }, 409);
      const o = outage('o9', { ...body, version: 1, state: 'draft', active: false, places: b.places.map((p, i) => ({ ...place(`z${i}`, Number(p.houseId.slice(1))), confirmed: false })), can: { ...ALL, edit: true, confirm: true, restore: false, terms: false } });
      m.outages.push(o);
      return json(o, 201);
    }
    const one = /^\/outages\/(o\d)(?:\/(\w+))?$/.exec(path);
    if (one) {
      const o = m.outages.find((x) => x.id === one[1])!;
      if (one[2] === 'history') return json({ items: [{ at: at(-90), action: 'registered', actorId: 'p1', actorName: 'Петров А. С.', note: null, places: ['ул. Учебная, 1'], changes: [] },
        { at: at(-60), action: 'terms', actorId: 'p1', actorName: 'Петров А. С.', note: 'Нет детали', places: [], changes: [{ field: 'reason', from: 'Авария', to: 'Порыв на вводе' }] }] });
      if (one[2] === 'tasks') {
        const { taskIds, skipped, ids, stale } = sorted(m, waiting, body as { taskIds: string[]; note?: string; expectedVersion?: number });
        waiting = waiting.filter((t) => !ids.includes(t.id));
        o.reports = { check: waiting.length, linked: o.reports.linked + ids.length };
        return json({ items: taskIds.map((taskId) => (skipped.includes(taskId) ? { taskId, linked: false, ...(stale ?? m.refuse[taskId]) } : { taskId, linked: true })) });
      }
      if (!one[2]) return json(o);
      const [b, status] = change(o, one[2], (body ?? {}) as Record<string, unknown>);
      return json(b, status);
    }
    if (/^\/tasks\/t\d\/outage-repair$/.test(path)) { const t = waiting.find((x) => path.includes(x.id))!; waiting = waiting.filter((x) => x !== t); return json({ ...t, outage: null }); }
    if (path === '/tasks') return json({ items: url.searchParams.get('quiet') === 'true' || url.searchParams.get('residentWaiting') || url.searchParams.getAll('status').includes('closed') ? [] : waiting, nextCursor: null, total: waiting.length });
    if (path === '/delegations' && method === 'POST') { const d = { id: `d${given.length}`, personName: 'Петров А. С.', state: 'active', startsAt: at(0), endsAt: null, createdAt: at(0), endedAt: null, ...body }; given.push(d); return json(d, 201); }
    if (path === '/resident-messages/unparsed') return json({ items: [], waiting: { count: 0, oldestAt: null } });
    return json({ items: path === '/delegations' ? given : [], total: 0 });
  });
  return m;
}
