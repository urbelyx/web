import { api } from './client';
import type { components } from './schema.d';
import type { Task } from './types';

type S = components['schemas'];
export type SignalDanger = S['SignalDanger'];
export type DangerReport = S['DangerReport'];
export type Signal = S['Signal'];
export type SignalWork = S['SignalWork'];
export type SignalKind = S['SignalKind'];
export type SignalTarget = S['SignalTarget'];
export type SignalDigest = S['SignalDigest'];
export type DigestItem = S['DigestItem'];
export type SignalRules = S['SignalRules'];
export type SignalRule = S['SignalRule'];
export type SignalStep = S['SignalStep'];
export type TaskDanger = S['TaskDanger'];

function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}
export interface SignalQuery { scope?: 'mine' | 'all'; state?: 'open' | 'ended'; taskId?: string }
const p = (signalId: string, key: string) => ({ params: { path: { signalId }, header: { 'Idempotency-Key': key } } });
/** Что человек решил: какие опасности закончились (номера записей) и на каком основании. */
export interface Verdict { dangers: string[]; basis: string }
/** Закончить аварию. Отдаём, что человек видел и что отметил: состав опасностей с тех пор изменился — ядро откажет, а не погасит их вслепую. */
type EndPath = '/signals/{signalId}/dismiss' | '/signals/{signalId}/resolve';
const end = async (path: EndPath, s: Signal, v: Verdict, key: string): Promise<void> => {
  const body = { dangersVersion: s.dangersVersion ?? null, basis: v.basis, ...(v.dangers.length ? { dangers: v.dangers } : {}) };
  take(await api.POST(path, { ...p(s.id, key), body }));
};
const t = (taskId: string, key: string) => ({ params: { path: { taskId }, header: { 'Idempotency-Key': key } } });

const d = (dangerId: string, key: string) => ({ params: { path: { dangerId }, header: { 'Idempotency-Key': key } } });

// Сигналы: кому сообщить, кто принял. Кто что может — решает ядро и присылает готовыми отметками (canAccept и другие).
export const signals = {
  list: async (query: SignalQuery, signal?: AbortSignal): Promise<Signal[]> => take(await api.GET('/signals', { params: { query }, signal })).items,
  digest: async (): Promise<SignalDigest> => take(await api.GET('/signals/digest')),
  accept: async (id: string, key: string): Promise<void> => { take(await api.POST('/signals/{signalId}/accept', p(id, key))); },
  release: async (id: string, key: string): Promise<void> => { take(await api.POST('/signals/{signalId}/release', p(id, key))); },
  confirm: async (id: string, key: string): Promise<void> => { take(await api.POST('/signals/{signalId}/confirm', p(id, key))); },
  dismiss: (s: Signal, v: Verdict, key: string): Promise<void> => end('/signals/{signalId}/dismiss', s, v, key),
  resolve: (s: Signal, v: Verdict, key: string): Promise<void> => end('/signals/{signalId}/resolve', s, v, key),
  /** Это одна опасность: обращения from переходят к into. Отдаём состав обеих, какой человек видел: изменился — ядро откажет. */
  merge: async (from: SignalDanger, into: SignalDanger, reason: string, key: string): Promise<void> => {
    take(await api.POST('/dangers/{dangerId}/merge', { ...d(from.id, key), body: { into: into.id, version: from.version, intoVersion: into.version, reason } }));
  },
  /** Отмеченные обращения — о другой опасности: о ней ядро сразу зовёт всех. */
  split: async (of: SignalDanger, reports: string[], reason: string, key: string): Promise<void> => {
    take(await api.POST('/dangers/{dangerId}/split', { ...d(of.id, key), body: { reports, version: of.version, reason } }));
  },
  /** Открытые заявки дома: чьи обращения стоят за опасностью. */
  houseTasks: async (houseId: string): Promise<Task[]> => {
    const out: Task[] = [];
    let cursor: string | undefined;
    do {
      const page = take(await api.GET('/tasks', { params: { query: { houseId, status: ['new', 'assigned', 'in_progress', 'done'], limit: 200, cursor, total: false } } }));
      out.push(...page.items);
      cursor = page.nextCursor ?? undefined;
    } while (cursor && out.length < 1000);
    return out;
  },
  /** Опасности заявки: сначала идущие, потом прошлые — с основанием и тем, кто решил. */
  dangersOf: async (taskId: string): Promise<TaskDanger[]> => take(await api.GET('/tasks/{taskId}/dangers', { params: { path: { taskId } } })).items,
  triage: async (taskId: string, key: string, takeOver: boolean): Promise<void> => { take(await api.POST('/tasks/{taskId}/triage', { ...t(taskId, key), body: { takeOver } })); },
  triageBack: async (taskId: string, key: string): Promise<void> => { take(await api.POST('/tasks/{taskId}/triage/release', t(taskId, key))); },
};
