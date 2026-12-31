import { api } from './client';
import type { components } from './schema.d';

// Распределение заявок (договор 0.39.0): кому предложено, сложность заявки.
type S = components['schemas'];
export type Dispatch = S['Dispatch'];
export type TaskOffer = S['TaskOffer'];
export type OfferRules = S['OfferRules'];

function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}

export const offers = {
  ofTask: async (taskId: string): Promise<TaskOffer[]> => take(await api.GET('/tasks/{taskId}/offers', { params: { path: { taskId } } })).items,
  setNote: async (taskId: string, note: string | null, key: string): Promise<void> => {
    take(await api.PUT('/tasks/{taskId}/offer-note', { params: { path: { taskId }, header: { 'Idempotency-Key': key } }, body: { note } }));
  },
  setComplexity: async (taskId: string, complexity: number | null, key: string): Promise<void> => {
    take(await api.PUT('/tasks/{taskId}/complexity', { params: { path: { taskId }, header: { 'Idempotency-Key': key } }, body: { complexity } }));
  },
};
