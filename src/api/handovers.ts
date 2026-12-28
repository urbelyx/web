import { api } from './client';
import type { components } from './schema.d';

// Передача заявки между службами: просьба, ответ принимающей службы, решение диспетчера. Решает и проверяет ядро.
type S = components['schemas'];
export type Handover = S['Handover'];
export type HandoverList = S['HandoverList'];

function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}
const p = (handoverId: string, key: string) => ({ params: { path: { handoverId }, header: { 'Idempotency-Key': key } } });

export const handovers = {
  list: async (open: boolean, cursor?: string): Promise<HandoverList> => take(await api.GET('/handovers', { params: { query: { open, limit: 50, cursor } } })),
  ofTask: async (taskId: string): Promise<Handover | null> => take(await api.GET('/handovers', { params: { query: { taskId, open: true } } })).items[0] ?? null,
  services: async () => take(await api.GET('/handovers/services')).items,
  request: async (taskId: string, key: string, body: S['HandoverRequest']): Promise<Handover> =>
    take(await api.POST('/tasks/{taskId}/handovers', { params: { path: { taskId }, header: { 'Idempotency-Key': key } }, body })),
  accept: async (id: string, key: string): Promise<void> => { take(await api.POST('/handovers/{handoverId}/accept', p(id, key))); },
  decline: async (id: string, key: string, reason: string): Promise<void> => { take(await api.POST('/handovers/{handoverId}/decline', { ...p(id, key), body: { reason } })); },
  withdraw: async (id: string, key: string): Promise<void> => { take(await api.POST('/handovers/{handoverId}/withdraw', p(id, key))); },
  settle: async (id: string, key: string, serviceId: string, reason: string): Promise<void> => {
    take(await api.POST('/handovers/{handoverId}/settle', { ...p(id, key), body: { serviceId, reason } }));
  },
};
