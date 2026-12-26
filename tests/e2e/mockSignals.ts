import type { Page } from '@playwright/test';

// Выдуманные сигналы: формы из договора 0.37, люди и адреса ненастоящие.
const at = (m: number) => new Date(Date.now() + m * 60000).toISOString();
const who = (personId: string, name: string, reason: string, over: Record<string, unknown> = {}) => ({ personId, name, reason, step: 0, notifiedAt: at(-3), sentAt: at(-3), ...over });

export const danger = (id: string, kind: string, title: string, places: string[] = []) =>
  ({ id, version: `${id}-1`, kind, title, places, foundAt: '2026-12-23T10:00:00.000Z', at: '2026-12-23T10:00:00.000Z', reports: [] });
export const reported = (d: ReturnType<typeof danger>, ...taskIds: string[]) => ({ ...d, reports: taskIds.map((taskId, i) => ({ id: `${d.id}-${i}`, taskId, taskNumber: 1400 + i, source: 'call', place: null, firstAt: d.at, at: d.at })) });
export const work = (taskId: string, over: Record<string, unknown> = {}) =>
  ({ taskId, taskNumber: 1401, serviceId: 's1', serviceName: 'ЖЭУ № 1', status: 'new', assigned: false, assignee: null as null | { id: string; name: string }, away: false, startedAt: null as null | string, lastActionAt: null as null | string, ...over });
export function signal(id: string, over: Record<string, unknown> = {}) {
  return { id, kind: 'emergency', subjectId: 'g', taskId: 't1', taskNumber: 1401, title: 'Нет горячей воды', addressText: 'ул. Учебная, 12', serviceId: 's1', serviceName: 'ЖЭУ № 1',
    state: 'open', step: 0, openedAt: at(-4), nextAt: at(2), acceptedBy: null as null | { id: string; name: string }, acceptedAt: null as null | string, endedAt: null, confirmed: false, reports: 3,
    noDuty: false, unreached: false, handover: false, mine: true, canAccept: true, canRelease: false, canConfirm: true, dangerAt: '2026-12-23T10:00:00.000Z', dangersVersion: 'v1', versionNow: 'v1',
    works: [] as ReturnType<typeof work>[],
    dangers: [danger('d0', 'requests', 'много обращений по дому')],
    recipients: [who('u', 'Иванова Елена', 'duty_dispatcher'), who('c1', 'Сафин Р. Р.', 'service_lead', { sentAt: null })], ...over };
}
export type FakeSignal = ReturnType<typeof signal>;

export async function mockSignals(page: Page, list: FakeSignal[]) {
  const calls: { path: string; key: string | undefined; body?: unknown }[] = [];
  await page.route('**/api/signals**', (r) => {
    const url = new URL(r.request().url());
    const act = /signals\/(\w+)\/(accept|release|confirm|dismiss|resolve)$/.exec(url.pathname);
    if (act) {
      const s = list.find((x) => x.id === act[1])!;
      calls.push({ path: `${act[1]}/${act[2]}`, key: r.request().headers()['idempotency-key'], body: r.request().postDataJSON() });
      const seen = (r.request().postDataJSON() as { dangersVersion?: string } | null)?.dangersVersion;
      const ended = (r.request().postDataJSON() as { dangers?: string[] } | null)?.dangers ?? [];
      if ((act[2] === 'resolve' || act[2] === 'dismiss') && seen !== s.versionNow) {
        s.dangersVersion = s.versionNow;
        return r.fulfill({ status: 409, json: { code: 'new_danger', message: 'Пока вы смотрели сигнал, опасности в нём изменились. Обновите карточку и решите ещё раз' } });
      }
      const take = { state: 'accepted', acceptedBy: { id: 'u', name: 'Иванова Елена' }, acceptedAt: at(0), nextAt: at(15), canAccept: false, canRelease: true };
      if (act[2] === 'accept') Object.assign(s, take);
      if (act[2] === 'confirm') Object.assign(s, take, { confirmed: true });
      if (act[2] === 'release') Object.assign(s, { state: 'open', acceptedBy: null, canAccept: true, canRelease: false, handover: true });
      if (act[2] === 'dismiss' || act[2] === 'resolve') {
        const left = s.dangers.filter((d) => !ended.includes(d.id));
        if (left.length) return r.fulfill({ json: Object.assign(s, { dangers: left }) });
        list.splice(list.indexOf(s), 1);
      }
      return r.fulfill({ json: s });
    }
    if (url.pathname.endsWith('/digest')) {
      const item = { taskId: 't5', number: 1405, title: 'Нет горячей воды', serviceName: 'ЖЭУ № 1', since: at(-70), waitingMinutes: 70, responsible: [{ id: 'c1', name: 'Сафин Р. Р.' }] };
      return r.fulfill({ json: { at: at(0), overdue: [item], reviews: [], unanswered: [{ ...item, responsible: [] }], overdueTotal: 140, reviewsTotal: 0, unansweredTotal: 1 } });
    }
    const past = url.searchParams.get('state') === 'ended';
    const task = url.searchParams.get('taskId');
    return r.fulfill({ json: { items: list.filter((s) => (s.state === 'ended') === past && (!task || s.taskId === task) && (url.searchParams.get('scope') !== 'mine' || s.mine)) } });
  });
  return calls;
}
