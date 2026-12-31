import type { Page, Route } from '@playwright/test';

// Выдуманное ядро: те же пути и формы, что в договоре. Адреса и телефоны ненастоящие.
const now = Date.now();
const at = (m: number) => new Date(now + m * 60000).toISOString();
const S = { jeu1: 's1', jeu2: 's2', avar: 's3', disp: 's0' };
const base = { orgId: 'o', description: null, source: { kind: 'call', externalId: null }, assigneeId: null, needsAttention: false,
  attentionReason: null as string | null, quiet: false, escalationLevel: 0, escalatedAt: null, startedAt: null, externalDueAt: null,
  emergencyGroup: null, emergency: false, externalState: null, resultNote: null, closedAt: null, resolution: null, cancelReason: null,
  returnReason: null, transferReason: null, wait: null, version: 1 };
function t(i: number, over: Record<string, unknown>) {
  return { ...base, id: `t${i}`, number: 1400 + i, workTypeId: 'w1', title: 'Нет горячей воды', serviceId: S.jeu1, status: 'new', dueAt: at(400 - i * 7),
    address: { text: `ул. Учебная, ${i % 9 + 1}`, houseId: `h${i % 9}`, premise: `кв. ${i * 3}`, entrance: null },
    applicantPhone: `+7 900 000-00-${String(i).padStart(2, '0')}`, receivedAt: at(-i * 9), createdAt: at(-i * 9), ...over };
}
export const TASKS = [
  t(1, { emergencyGroup: 'g', emergency: true, escalationLevel: 2, address: { text: 'ул. Учебная, 12', houseId: 'h12', premise: 'кв. 31', entrance: null } }),
  t(2, { emergencyGroup: 'g', emergency: true, address: { text: 'ул. Учебная, 12', houseId: 'h12', premise: 'кв. 8', entrance: null } }),
  t(3, { workTypeId: null, title: 'шумит в подвале, капает', serviceId: S.disp, needsAttention: true, attentionReason: 'unknown_topic',
    description: 'В подвале что-то шумит и капает второй день, запах сырости. Просим прислать кого-нибудь посмотреть до вечера.' }),
  t(4, { needsAttention: true, attentionReason: 'no_one_on_duty', serviceId: S.avar, workTypeId: 'w3', title: 'Течь' }),
  t(5, { status: 'assigned', assigneeId: 'p1', dueAt: at(-70), escalationLevel: 2 }),
  t(6, { status: 'in_progress', assigneeId: 'p2', serviceId: S.jeu2, workTypeId: 'w2', title: 'Засор канализации: засор унитаза', dueAt: at(45) }),
  t(7, { status: 'done', assigneeId: 'p1' }),
  ...Array.from({ length: 14 }, (_, k) => t(10 + k, { status: 'assigned', assigneeId: k % 2 ? 'p1' : 'p2', workTypeId: k % 2 ? 'w2' : 'w1' })),
  t(40, { quiet: true, needsAttention: true, attentionReason: 'unknown_topic', workTypeId: null }),
];
const DIR = {
  services: [{ id: S.disp, title: 'Диспетчерская', isDefault: true }, { id: S.jeu1, title: 'ЖЭУ № 1', isDefault: false },
    { id: S.jeu2, title: 'ЖЭУ № 2', isDefault: false }, { id: S.avar, title: 'Аварийная', isDefault: false }],
  people: [{ id: 'p1', name: 'Петров А. С.', active: true, memberships: [{ serviceId: S.jeu1, position: 'worker' }] },
    { id: 'p2', name: 'Хасанов Т. М.', active: true, memberships: [{ serviceId: S.jeu1, position: 'worker' }, { serviceId: S.jeu2, position: 'worker' }] }],
  workTypes: [{ id: 'w1', title: 'Нет горячей воды', serviceId: null }, { id: 'w2', title: 'Засор канализации', serviceId: null },
    { id: 'w3', title: 'Течь в квартире', serviceId: S.avar }],
  houseService: Array.from({ length: 13 }, (_, i) => ({ houseId: `h${i}`, serviceId: i % 2 ? S.jeu2 : S.jeu1 })),
};
const ME = { userId: 'u', orgId: 'o', name: 'Иванова Елена', roles: ['dispatcher'],
  grants: ['self.view', 'tasks.view', 'tasks.create', 'tasks.assign', 'tasks.handover', 'tasks.cancel', 'tasks.resolve', 'people.view', 'services.view'].map((p) => ({ permission: p, scope: 'org' })) };

/** Отложить и продолжить. Названа опасность — ядро не откладывает. */
function waitRoute(x: ReturnType<typeof t>, method: string, body: { reason: string; until: string; note?: string } | null) {
  const wait = method === 'POST' && body && !/газ/.test(body.note ?? '')
    ? { reason: body.reason, until: body.until, note: body.note ?? null, since: new Date().toISOString(), by: { id: 'u', name: 'Проверка' } } : null;
  return Object.assign(x, { wait, version: x.version + 1 });
}

/** По адресу ничего не происходит. */
export const QUIET_HOUSE = { complete: true, owner: { kind: 'own', partnerTitle: null }, outages: [], tasks: [], total: 0, today: { requests: 0, premises: 0 } };

// Справочники и состояние: ответы, которые не меняются от действий.
function fixedRoute(path: string, opts: { stekDown?: boolean; bot?: 'gone' | 'deaf' | 'ok' }): unknown {
  if (path === '/me') return (ME);
  if (path === '/services') return ({ items: DIR.services });
  if (path === '/absences') return ({ items: [] });
  if (path === '/people') return ({ items: DIR.people });
  if (path === '/work-types') return ({ items: DIR.workTypes });
  if (path === '/tasks/workload') return ({ items: [
      { personId: 'p2', name: 'Хасанов Т. М.', position: 'worker', onDuty: true, absent: false, open: 3, inProgress: 1, waiting: 2 },
      { personId: 'p1', name: 'Петров А. С.', position: 'worker', onDuty: false, absent: true, absenceKind: 'vacation', open: 8, inProgress: 0, waiting: 0 }] });
  if (path === '/integration/status') return ({ items: [{ connector: 'accounting', lastHeartbeatAt: at(-40), sourceReachable: !opts.stekDown,
      stale: !!opts.stekDown, streams: [{ stream: 'calls', lastReadAt: opts.stekDown ? '2026-12-11T04:20:00Z' : at(-1) }] },
      ...(opts.bot ? [{ connector: 'messenger', lastHeartbeatAt: opts.bot === 'gone' ? '2026-12-11T05:40:00Z' : new Date().toISOString(),
        sourceReachable: opts.bot !== 'deaf', stale: opts.bot !== 'ok', streams: [] }] : [])] });
  if (path === '/houses') return ({ items: [{ id: 'h12', addressText: 'ул. Учебная, 12', active: true }] });
  if (path === '/handovers') return ({ items: [], nextCursor: null, counts: { incoming: 0, outgoing: 0, disputes: 0 } });
  if (/^\/houses\/[^/]+\/now$/.test(path)) return QUIET_HOUSE;
  if (path === '/houses/services') return ({ items: DIR.houseService });
  return undefined;
}

export interface Failed { id: string; createdAt: string; failedAt: string; attempts: number; error: string | null; text: string; taskId: string | null; taskNumber: number | null }
export interface Unread { id: string; receivedAt: string; sentAt: string | null; text: string | null; about: string; photos: number; danger: boolean; attempts: number; reason: string; residentName: string | null; phone: string | null; waitsAnswer?: boolean }
export interface Mock {
  calls: { method: string; path: string; body: unknown; key: string | undefined }[]; tasks: typeof TASKS; failed: Failed[];
  /** Неразобранные сообщения жителей; waiting — записаны и ещё ждут разбора. closeFails — столько раз закрыть не выйдет. */
  unread: Unread[]; waiting: { count: number; oldestAt: string | null }; closeFails: number;
}

function addTask(m: Mock, b: Record<string, unknown>) {
  const x = { ...TASKS[0]!, ...b, id: 't99', number: 1499, status: 'new', emergencyGroup: null, emergency: false, escalationLevel: 0, version: 1, receivedAt: new Date().toISOString() };
  m.tasks.push(x as (typeof TASKS)[number]);
  return x;
}

// Договор 0.34: правка адреса и описания, недоставленные сообщения жителям.
function panel034(m: Mock, route: Route, path: string, method: string): Promise<void> | undefined {
  const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === '/resident-messages/failed') return json({ items: m.failed });
    const retry = /^\/resident-messages\/failed\/(f\d+)\/retry$/.exec(path);
    if (retry) { m.failed = m.failed.filter((f) => f.id !== retry[1]); return route.fulfill({ status: 204 }); }
    if (path === '/resident-messages/unparsed') return json({ items: m.unread, waiting: m.waiting });
    const close = /^\/resident-messages\/unparsed\/(u\d+)\/close$/.exec(path);
    if (close) {
      if (m.closeFails-- > 0) return json({ code: 'internal', message: 'Внутренняя ошибка' }, 500);
      if (!m.unread.some((u) => u.id === close[1])) return json({ code: 'already_closed', message: 'Это сообщение уже закрыто или разобрано' }, 409);
      m.unread = m.unread.filter((u) => u.id !== close[1]);
      return route.fulfill({ status: 204 });
    }
    const waitOf = /^\/tasks\/(t\d+)\/wait$/.exec(path);
    if (waitOf) return json(waitRoute(m.tasks.find((y) => y.id === waitOf[1])!, method, route.request().postDataJSON?.()));
    const edit = /^\/tasks\/(t\d+)$/.exec(path);
    if (edit && method === 'PATCH') {
      const x = m.tasks.find((y) => y.id === edit[1])!;
      const body = route.request().postDataJSON?.() ?? {};
      if (body.expectedVersion !== x.version) return json({ code: 'stale_version', message: 'Задачу уже изменили' }, 409);
      x.version += 1;
      if (body.address) x.address = body.address;
      if ('description' in body) (x as { description: string | null }).description = body.description;
      return json(x);
    }
  return undefined;
}

export async function mockCore(page: Page, opts: { signedIn?: boolean; fail?: boolean; stale?: boolean; stekDown?: boolean; bot?: 'gone' | 'deaf' | 'ok' } = {}): Promise<Mock> {
  const m: Mock = { calls: [], tasks: structuredClone(TASKS), failed: [], unread: [], waiting: { count: 0, oldestAt: null }, closeFails: 0 };
  if (opts.signedIn !== false) {
    await page.addInitScript(() => localStorage.setItem('urbelyx.session', JSON.stringify({ token: 'x', expiresAt: '2999-01-01T00:00:00Z', mustChangePassword: false })));
  }
  await page.route('**/api/**', async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^\/api/, '');
    const method = route.request().method();
    m.calls.push({ method, path, body: route.request().postDataJSON?.() ?? null, key: route.request().headers()['idempotency-key'] });
    if (opts.fail) return route.fulfill({ status: 503, json: { code: 'unavailable', message: 'Ядро недоступно' } });
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === '/auth/login') return json({ token: 'x', expiresAt: '2999-01-01T00:00:00Z', mustChangePassword: false });
    const fixed = fixedRoute(path, opts);
    if (fixed !== undefined) return json(fixed);
    if (path === '/tasks' && method === 'POST') return json(addTask(m, route.request().postDataJSON()), 201);
    if (path === '/tasks' && method === 'GET') {
      const st = url.searchParams.getAll('status');
      const quiet = url.searchParams.get('quiet') === 'true';
      const q = (url.searchParams.get('q') ?? '').replace(/^№/, '');
      const waiting = url.searchParams.get('residentWaiting') === 'true';
      const items = m.tasks.filter((x) => (!waiting || (x as { residentWaiting?: boolean }).residentWaiting) && (!st.length || st.includes(x.status)) && x.quiet === quiet
        && (!q || String(x.number) === q || x.address.text.includes(q) || x.title.toLowerCase().includes(q.toLowerCase())));
      return json({ items: items.slice(0, Number(url.searchParams.get('limit') ?? 50)), nextCursor: null, total: items.length });
    }
    const extra = panel034(m, route, path, method);
    if (extra) return extra;
    const hist = /^\/tasks\/(t\d+)\/history$/.exec(path);
    if (hist) return json({ items: [{ at: at(-30), action: 'created', actorId: null, actorName: null }, { at: at(-5), action: 'assign', actorId: 'u', actorName: 'Иванова Елена', assigneeName: 'Петров А. С.' }] });
    const act = /^\/tasks\/(t\d+)\/(classify|assign|start|complete|cancel|confirm|resolve|transfer|return)$/.exec(path);
    if (act) {
      const x = m.tasks.find((y) => y.id === act[1])!;
      const body = route.request().postDataJSON?.() ?? {};
      if (opts.stale || body.expectedVersion !== x.version) return json({ code: 'stale_version', message: 'Задачу уже изменили' }, 409);
      x.version += 1;
      const closed = { closedAt: new Date().toISOString() };
      if (act[2] === 'classify') Object.assign(x, { workTypeId: body.workTypeId, serviceId: body.serviceId ?? S.jeu1, needsAttention: false, attentionReason: null });
      if (act[2] === 'assign') Object.assign(x, { assigneeId: body.assigneeId, status: 'assigned' });
      if (act[2] === 'start' || act[2] === 'complete') Object.assign(x, act[2] === 'start' ? { status: 'in_progress' } : { status: 'done', resultNote: body.note });
      if (act[2] === 'cancel') Object.assign(x, { status: 'cancelled', cancelReason: body.reason, ...closed });
      if (act[2] === 'resolve') Object.assign(x, { status: 'closed', resolution: body.kind, resultNote: body.note, ...closed });
      if (act[2] === 'transfer') Object.assign(x, { serviceId: body.serviceId, assigneeId: null, status: 'new', transferReason: body.reason });
      if (act[2] === 'return') Object.assign(x, { status: 'in_progress', returnReason: body.reason });
      if (act[2] === 'confirm') Object.assign(x, { status: 'closed', ...closed });
      return json(x);
    }
    return json({ code: 'not_found', message: 'Нет такого запроса' }, 404);
  });
  return m;
}
