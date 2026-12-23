import { api } from './client';
import type { components } from './schema.d';

type S = components['schemas'];
/** dangerAt — когда в последний раз назвали новую опасность; ядро присылает его с api 43 (edfb51a), в общий договор он войдёт при сведении. */
export type Signal = S['Signal'] & { dangerAt?: string | null };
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
/** Закончить аварию. Отдаём, какую опасность человек видел: назвали новую — ядро откажет, а не погасит её вслепую. */
type EndPath = '/signals/{signalId}/dismiss';
const end = async (path: string, s: Signal, key: string): Promise<void> => {
  const body = s.dangerAt === undefined ? {} : { body: { dangerAt: s.dangerAt } };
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
  dismiss: (s: Signal, key: string): Promise<void> => end('/signals/{signalId}/dismiss', s, key),
  resolve: (s: Signal, key: string): Promise<void> => end('/signals/{signalId}/resolve', s, key),
  triage: async (taskId: string, key: string, takeOver: boolean): Promise<void> => { take(await api.POST('/tasks/{taskId}/triage', { ...t(taskId, key), body: { takeOver } })); },
  triageBack: async (taskId: string, key: string): Promise<void> => { take(await api.POST('/tasks/{taskId}/triage/release', t(taskId, key))); },
};
