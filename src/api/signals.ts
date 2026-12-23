import { api } from './client';
import type { components } from './schema.d';

type S = components['schemas'];
export type Signal = S['Signal'];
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
const t = (taskId: string, key: string) => ({ params: { path: { taskId }, header: { 'Idempotency-Key': key } } });

// Сигналы: кому сообщить, кто принял. Кто что может — решает ядро и присылает готовыми отметками (canAccept и другие).
export const signals = {
  list: async (query: SignalQuery): Promise<Signal[]> => take(await api.GET('/signals', { params: { query } })).items,
  digest: async (): Promise<SignalDigest> => take(await api.GET('/signals/digest')),
  accept: async (id: string, key: string): Promise<void> => { take(await api.POST('/signals/{signalId}/accept', p(id, key))); },
  release: async (id: string, key: string): Promise<void> => { take(await api.POST('/signals/{signalId}/release', p(id, key))); },
  confirm: async (id: string, key: string): Promise<void> => { take(await api.POST('/signals/{signalId}/confirm', p(id, key))); },
  dismiss: async (id: string, key: string): Promise<void> => { take(await api.POST('/signals/{signalId}/dismiss', p(id, key))); },
  triage: async (taskId: string, key: string, takeOver: boolean): Promise<void> => { take(await api.POST('/tasks/{taskId}/triage', { ...t(taskId, key), body: { takeOver } })); },
  triageBack: async (taskId: string, key: string): Promise<void> => { take(await api.POST('/tasks/{taskId}/triage/release', t(taskId, key))); },
};
