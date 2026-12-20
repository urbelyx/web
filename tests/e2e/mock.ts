import type { Page, Route } from '@playwright/test';

// Выдуманное ядро: те же пути и формы, что в договоре. Адреса и телефоны ненастоящие.
const now = Date.now();
const at = (m: number) => new Date(now + m * 60000).toISOString();
const S = { jeu1: 's1', jeu2: 's2', avar: 's3', disp: 's0' };
const base = { orgId: 'o', description: null, source: { kind: 'call', externalId: null }, assigneeId: null, needsAttention: false,
  attentionReason: null, quiet: false, escalationLevel: 0, escalatedAt: null, startedAt: null, externalDueAt: null,
  emergencyGroup: null, externalState: null, resultNote: null, closedAt: null };
function t(i: number, over: Record<string, unknown>) {
  return { ...base, id: `t${i}`, workTypeId: 'w1', title: 'Нет горячей воды', serviceId: S.jeu1, status: 'new', dueAt: at(400 - i * 7),
    address: { text: `ул. Учебная, ${i % 9 + 1}`, houseId: `h${i % 9}`, premise: `кв. ${i * 3}`, entrance: null },
    applicantPhone: `+7 900 000-00-${String(i).padStart(2, '0')}`, receivedAt: at(-i * 9), createdAt: at(-i * 9), ...over };
}
export const TASKS = [
  t(1, { emergencyGroup: 'g', escalationLevel: 2, address: { text: 'ул. Учебная, 12', houseId: 'h12', premise: 'кв. 31', entrance: null } }),
  t(2, { emergencyGroup: 'g', address: { text: 'ул. Учебная, 12', houseId: 'h12', premise: 'кв. 8', entrance: null } }),
  t(3, { workTypeId: null, title: 'шумит в подвале, капает', serviceId: S.disp, needsAttention: true, attentionReason: 'unknown_topic',
    description: 'В подвале что-то шумит и капает второй день, запах сырости. Просим прислать кого-нибудь посмотреть до вечера.' }),
  t(4, { needsAttention: true, attentionReason: 'no_one_on_duty', serviceId: S.avar, workTypeId: 'w3', title: 'Течь' }),
  t(5, { status: 'assigned', assigneeId: 'p1', dueAt: at(-70), escalationLevel: 2 }),
  t(6, { status: 'in_progress', assigneeId: 'p2', serviceId: S.jeu2, workTypeId: 'w2', dueAt: at(45) }),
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
  grants: ['tasks.view', 'tasks.create', 'tasks.assign', 'tasks.cancel', 'people.view', 'services.view'].map((p) => ({ permission: p, scope: 'org' })) };

export interface Mock { calls: { method: string; path: string; body: unknown }[]; tasks: typeof TASKS }

export async function mockCore(page: Page, opts: { signedIn?: boolean; fail?: boolean } = {}): Promise<Mock> {
  const m: Mock = { calls: [], tasks: structuredClone(TASKS) };
  if (opts.signedIn !== false) {
    await page.addInitScript(() => localStorage.setItem('urbelyx.session', JSON.stringify({ token: 'x', expiresAt: '2999-01-01T00:00:00Z', mustChangePassword: false })));
  }
  await page.route('**/api/**', async (route: Route) => {
    const url = new URL(route.request().url());
    const path = url.pathname.replace(/^\/api/, '');
    const method = route.request().method();
    m.calls.push({ method, path, body: route.request().postDataJSON?.() ?? null });
    if (opts.fail) return route.fulfill({ status: 503, json: { code: 'unavailable', message: 'Ядро недоступно' } });
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (path === '/auth/login') return json({ token: 'x', expiresAt: '2999-01-01T00:00:00Z', mustChangePassword: false });
    if (path === '/me') return json(ME);
    if (path === '/services') return json({ items: DIR.services });
    if (path === '/people') return json({ items: DIR.people });
    if (path === '/work-types') return json({ items: DIR.workTypes });
    if (path === '/houses/services') return json({ items: DIR.houseService });
    if (path === '/tasks' && method === 'GET') return json({ items: m.tasks.filter((x) => x.status === url.searchParams.get('status')), nextCursor: null });
    const act = /^\/tasks\/(t\d+)\/(classify|assign|cancel|confirm)$/.exec(path);
    if (act) {
      const x = m.tasks.find((y) => y.id === act[1])!;
      const body = route.request().postDataJSON?.() ?? {};
      if (act[2] === 'classify') Object.assign(x, { workTypeId: body.workTypeId, serviceId: body.serviceId ?? S.jeu1, needsAttention: false, attentionReason: null });
      if (act[2] === 'assign') Object.assign(x, { assigneeId: body.assigneeId, status: 'assigned' });
      if (act[2] === 'cancel') Object.assign(x, { status: 'cancelled', closedAt: new Date().toISOString() });
      return json(x);
    }
    return json({ code: 'not_found', message: 'Нет такого запроса' }, 404);
  });
  return m;
}
