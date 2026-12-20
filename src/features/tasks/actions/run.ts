import { api } from '../../../api/client';

// Действия над заявкой — только запросы договора. Решает и проверяет ядро.
type R = { error?: unknown };
const p = (id: string) => ({ params: { path: { taskId: id } } });

async function ok(r: Promise<R>): Promise<void> {
  const res = await r;
  if (res.error !== undefined) throw res.error;
}

export const actions = {
  classify: (id: string, workTypeId: string, serviceId?: string) =>
    ok(api.POST('/tasks/{taskId}/classify', { ...p(id), body: serviceId ? { workTypeId, serviceId } : { workTypeId } })),
  assign: (id: string, assigneeId: string) => ok(api.POST('/tasks/{taskId}/assign', { ...p(id), body: { assigneeId } })),
  cancel: (id: string, reason: string) => ok(api.POST('/tasks/{taskId}/cancel', { ...p(id), body: { reason } })),
  confirm: (id: string) => ok(api.POST('/tasks/{taskId}/confirm', p(id))),
};
