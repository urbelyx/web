import { api } from './client';
import type { components } from './schema.d';

// Отключение и подключение света должникам (договор 0.18+, power.manage). Ядро только создаёт заявки в ЖЭУ дома;
// жителю ничего не уходит, в учётную систему ничего не пишется.
export type PowerKind = components['schemas']['PowerKind'];
export type PowerCandidate = components['schemas']['PowerCandidate'];
export type PowerJob = components['schemas']['PowerJob'];
export type NoticeMethod = components['schemas']['NoticeMethod'];
export type JobState = 'open' | 'reported' | 'entered' | 'all';
export const PAGE = 50;

function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}

export const power = {
  candidates: async (kind: PowerKind, serviceId: string, offset: number) =>
    take(await api.GET('/power/candidates', { params: { query: { kind, ...(serviceId && { serviceId }), limit: PAGE, offset } } })),
  jobs: async (state: JobState, offset: number) => take(await api.GET('/power/jobs', { params: { query: { state, limit: PAGE, offset } } })),
  create: async (body: components['schemas']['PowerJobInput'], key: string) =>
    take(await api.POST('/power/jobs', { params: { header: { 'Idempotency-Key': key } }, body })),
  entered: async (taskId: string) => take(await api.POST('/power/jobs/{taskId}/entered', { params: { path: { taskId } } })),
};

export const METHOD: Record<NoticeMethod, string> = { hand: 'вручили лично', registered_mail: 'заказным письмом', receipt: 'в квитанции', message: 'сообщением', other: 'по-другому' };
export const day = (iso: string) => new Date(iso).toLocaleDateString('ru-RU');
