import { api } from './client';
import type { components } from './schema';
import type { Task } from './types';

// Единый реестр отключений (договор 0.42). Что можно сделать с записью, говорит ядро в поле can.
type S = components['schemas'];
export type Outage = S['Outage'];
export type OutagePlace = S['OutagePlace'];
export type OutageCreate = S['OutageCreate'];
export type OutageUpdate = S['OutageUpdate'];
export type OutageTerms = S['OutageTerms'];
export type PlaceInput = S['OutagePlaceInput'];
export type OutageEvent = S['OutageHistory']['items'][number];
export type LinkResult = S['OutageTasksResult']['items'][number];
export type Notice = S['HouseNotice'];
export type Delegation = S['Delegation'];
export type OutageView = 'active' | 'pending' | 'planned' | 'finished';

const codeOf = (e: unknown) => (e && typeof e === 'object' && 'code' in e ? (e as { code: string }).code : '');
export const isStale = (e: unknown) => codeOf(e) === 'outage_stale';
/** Такая запись уже есть: ядро прислало её — предлагаем дополнить. */
export const existingOf = (e: unknown): Outage[] => (codeOf(e) === 'outage_exists' ? ((e as { existing?: Outage[] }).existing ?? []) : []);

async function take<T>(r: Promise<{ data?: T; error?: unknown }>): Promise<T> {
  const { data, error } = await r;
  if (codeOf(error) === 'stale_version') throw { code: 'outage_stale', message: 'Запись только что изменил другой сотрудник. Ниже — как она выглядит сейчас.' };
  if (error !== undefined || data === undefined) throw error ?? new Error('empty');
  return data;
}

const at = (o: Outage) => ({ params: { path: { outageId: o.id } } });

export const outages = {
  list: (view: OutageView, cursor?: string) => take(api.GET('/outages', { params: { query: { view, limit: 50, cursor } } })),
  get: (id: string) => take(api.GET('/outages/{outageId}', { params: { path: { outageId: id } } })),
  history: async (o: Outage) => (await take(api.GET('/outages/{outageId}/history', at(o)))).items,
  create: (body: OutageCreate) => take(api.POST('/outages', { body })),
  update: (o: Outage, body: OutageUpdate) => take(api.PATCH('/outages/{outageId}', { ...at(o), body: { ...body, expectedVersion: o.version } })),
  addPlaces: (o: Outage, places: PlaceInput[]) => take(api.POST('/outages/{outageId}/places', { ...at(o), body: { places, expectedVersion: o.version } })),
  confirm: (o: Outage) => take(api.POST('/outages/{outageId}/confirm', { ...at(o), body: { expectedVersion: o.version } })),
  terms: (o: Outage, body: OutageTerms) => take(api.POST('/outages/{outageId}/terms', { ...at(o), body: { ...body, expectedVersion: o.version } })),
  restore: (o: Outage, body: { places?: PlaceInput[]; restoredAt?: string; note?: string }) =>
    take(api.POST('/outages/{outageId}/restore', { ...at(o), body: { ...body, expectedVersion: o.version } })),
  cancel: (o: Outage, reason: string) => take(api.POST('/outages/{outageId}/cancel', { ...at(o), body: { reason, expectedVersion: o.version } })),
  /** Обращения, которые ждут решения: относятся ли они к этому отключению. */
  waiting: (id: string) => take(api.GET('/tasks', { params: { query: { outageId: id, outageLink: 'check', limit: 200, total: false } } })),
  /** Подтвердить связь сразу нескольких. Каждое остаётся отдельным; что не подошло — с причиной. note — для одного, если связь неоднозначна; version — какой сотрудник видел заявку. */
  link: async (id: string, taskIds: string[], seen?: { note?: string; version: number }) =>
    (await take(api.POST('/outages/{outageId}/tasks', { params: { path: { outageId: id } }, body: { taskIds, ...(seen ? { note: seen.note, expectedVersion: seen.version } : {}) } }))).items,
  repair: (t: Task, key: string) => take(api.POST('/tasks/{taskId}/outage-repair',
    { params: { path: { taskId: t.id }, header: { 'Idempotency-Key': key } }, body: { expectedVersion: t.version } })),
  notices: async () => (await take(api.GET('/notices'))).items,
};

/** Полномочия по отключениям — виды общих именных полномочий ядра. */
export const POWERS = {
  outage_register: 'Регистрировать', outage_confirm: 'Подтверждать и менять сроки', outage_close: 'Отмечать восстановление', notice_publish: 'Публиковать объявления жителям',
} as const;
export type Power = keyof typeof POWERS;

export const powers = {
  list: async () => (await take(api.GET('/delegations'))).items.filter((d) => d.kind in POWERS),
  give: (body: S['DelegationCreate']) => take(api.POST('/delegations', { body })),
  stop: (id: string, reason: string) => take(api.POST('/delegations/{delegationId}/end', { params: { path: { delegationId: id } }, body: { reason } })),
};
