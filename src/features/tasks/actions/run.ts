import { api } from '../../../api/client';
import type { components } from '../../../api/schema';
import type { Task } from '../../../api/types';

// Действия над заявкой — только запросы договора. Решает и проверяет ядро.
// expectedVersion — версия, которую видел человек: если заявку уже изменили, ядро ответит 409 stale_version.
// Idempotency-Key — один на действие: повтор после обрыва связи не выполнит его дважды.
type R = { error?: unknown };
export type ResolveKind = 'consultation' | 'solved_by_phone';
export type WaitReason = components['schemas']['TaskWaitReason'];
export type FieldResult = components['schemas']['FieldResult'];

const p = (t: Task, key: string) => ({ params: { path: { taskId: t.id }, header: { 'Idempotency-Key': key } } });

async function ok(r: Promise<R>): Promise<void> {
  const res = await r;
  if (res.error !== undefined) throw res.error;
}

export const actions = {
  classify: (t: Task, key: string, workTypeId: string, serviceId?: string) =>
    ok(api.POST('/tasks/{taskId}/classify', { ...p(t, key), body: { workTypeId, ...(serviceId ? { serviceId } : {}), expectedVersion: t.version } })),
  assign: (t: Task, key: string, assigneeId: string) =>
    ok(api.POST('/tasks/{taskId}/assign', { ...p(t, key), body: { assigneeId, expectedVersion: t.version } })),
  start: (t: Task, key: string) =>
    ok(api.POST('/tasks/{taskId}/start', { ...p(t, key), body: { expectedVersion: t.version } })),
  /** Отложена ли: если в пояснении названа опасность, ядро не откладывает, а зовёт людей. */
  wait: async (t: Task, key: string, w: { reason: WaitReason; until: string; note: string }): Promise<boolean> => {
    const res = await api.POST('/tasks/{taskId}/wait', { ...p(t, key), body: { reason: w.reason, until: w.until, ...(w.note ? { note: w.note } : {}), expectedVersion: t.version } });
    if (res.error !== undefined) throw res.error;
    return res.data.wait !== null;
  },
  resume: (t: Task, key: string) => {
    const { path, header } = p(t, key).params;
    return ok(api.DELETE('/tasks/{taskId}/wait', { params: { path, header, query: { expectedVersion: t.version } } }));
  },
  complete: (t: Task, key: string, note: string, fieldResult?: FieldResult) =>
    ok(api.POST('/tasks/{taskId}/complete', { ...p(t, key), body: { note, ...(fieldResult ? { fieldResult } : {}), expectedVersion: t.version } })),
  cancel: (t: Task, key: string, reason: string) =>
    ok(api.POST('/tasks/{taskId}/cancel', { ...p(t, key), body: { reason, expectedVersion: t.version } })),
  /** Номер новой заявки. */
  split: async (t: Task, key: string, workTypeId: string, description: string): Promise<number> => {
    const res = await api.POST('/tasks/{taskId}/split', { ...p(t, key), body: { workTypeId, description, expectedVersion: t.version } });
    if (res.error !== undefined) throw res.error;
    return res.data.number;
  },
  confirm: (t: Task, key: string) =>
    ok(api.POST('/tasks/{taskId}/confirm', { ...p(t, key), body: { expectedVersion: t.version } })),
  back: (t: Task, key: string, reason: string) =>
    ok(api.POST('/tasks/{taskId}/return', { ...p(t, key), body: { reason, expectedVersion: t.version } })),
  resolve: (t: Task, key: string, kind: ResolveKind, note: string) =>
    ok(api.POST('/tasks/{taskId}/resolve', { ...p(t, key), body: { kind, note, expectedVersion: t.version } })),
  transfer: (t: Task, key: string, serviceId: string, reason: string, workTypeId?: string) =>
    ok(api.POST('/tasks/{taskId}/transfer', { ...p(t, key), body: { serviceId, reason, ...(workTypeId ? { workTypeId } : {}), expectedVersion: t.version } })),
};
