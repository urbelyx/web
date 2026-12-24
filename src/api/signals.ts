import { api } from './client';
import type { components } from './schema.d';

type S = components['schemas'];
export type DangerKind = S['HazardKind'] | 'requests';
/**
 * dangers — что назвали и ещё не закончили, dangerAt — когда назвали в последний раз.
 * Ядро присылает их с api 43 (63dc1b4), в общий договор они войдут при сведении.
 */
export type Signal = S['Signal'] & { dangerAt?: string | null; dangers?: { kind: DangerKind; at: string }[] };
export type SignalKind = S['SignalKind'];
export type SignalTarget = S['SignalTarget'];
export type SignalDigest = S['SignalDigest'];
export type DigestItem = S['DigestItem'];
export type SignalRules = S['SignalRules'];
export type SignalRule = S['SignalRule'];
export type SignalStep = S['SignalStep'];
export type HazardKind = S['HazardKind'];

function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}
export interface SignalQuery { scope?: 'mine' | 'all'; state?: 'open' | 'ended'; taskId?: string }
const p = (signalId: string, key: string) => ({ params: { path: { signalId }, header: { 'Idempotency-Key': key } } });
/** Закончить аварию. Отдаём, что человек видел и что отметил: назвали новую опасность — ядро откажет, а не погасит её вслепую. */
type EndPath = '/signals/{signalId}/dismiss';
const end = async (path: string, s: Signal, kinds: DangerKind[], key: string): Promise<void> => {
  const body = { body: { dangerAt: s.dangerAt ?? null, ...(kinds.length ? { kinds } : {}) } };
  take(await api.POST(path as EndPath, { ...p(s.id, key), ...body } as ReturnType<typeof p>));
};
const t = (taskId: string, key: string) => ({ params: { path: { taskId }, header: { 'Idempotency-Key': key } } });

// Сигналы: кому сообщить, кто принял. Кто что может — решает ядро и присылает готовыми отметками (canAccept и другие).
export const signals = {
  list: async (query: SignalQuery): Promise<Signal[]> => take(await api.GET('/signals', { params: { query } })).items,
  digest: async (): Promise<SignalDigest> => take(await api.GET('/signals/digest')),
  accept: async (id: string, key: string): Promise<void> => { take(await api.POST('/signals/{signalId}/accept', p(id, key))); },
  release: async (id: string, key: string): Promise<void> => { take(await api.POST('/signals/{signalId}/release', p(id, key))); },
  confirm: async (id: string, key: string): Promise<void> => { take(await api.POST('/signals/{signalId}/confirm', p(id, key))); },
  dismiss: (s: Signal, kinds: DangerKind[], key: string): Promise<void> => end('/signals/{signalId}/dismiss', s, kinds, key),
  resolve: (s: Signal, kinds: DangerKind[], key: string): Promise<void> => end('/signals/{signalId}/resolve', s, kinds, key),
  triage: async (taskId: string, key: string, takeOver: boolean): Promise<void> => { take(await api.POST('/tasks/{taskId}/triage', { ...t(taskId, key), body: { takeOver } })); },
  triageBack: async (taskId: string, key: string): Promise<void> => { take(await api.POST('/tasks/{taskId}/triage/release', t(taskId, key))); },
};
