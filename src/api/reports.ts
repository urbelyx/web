import { api } from './client';
import { loadWorkload } from './load';
import type { components } from './schema';

type S = components['schemas'];
export type TaskReport = S['TaskReport'];
export type CurrentWork = NonNullable<S['TaskReportAccept']['currentWork']>;

function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}
const p = (reportId: string, key: string) => ({ params: { path: { reportId }, header: { 'Idempotency-Key': key } } });

/** Отчёты с телефонов: ядро сохраняет их, даже если заявку изменили или передали, и ждёт решения (договор 0.38.0). */
export const reports = {
  waiting: async () => take(await api.GET('/task-reports', { params: { query: { limit: 100 } } })).items,
  ofTask: async (taskId: string) => take(await api.GET('/tasks/{taskId}/reports', { params: { path: { taskId } } })).items,
  get: async (reportId: string) => take(await api.GET('/task-reports/{reportId}', { params: { path: { reportId } } })),
  photo: async (reportId: string, photoId: string, size: 'small' | 'full'): Promise<Blob> => {
    const r = await api.GET('/task-reports/{reportId}/photos/{photoId}', { params: { path: { reportId, photoId }, query: { size } }, parseAs: 'blob' });
    if (r.error || !r.data) throw r.error;
    return r.data as Blob;
  },
  takeOver: async (id: string, key: string) => take(await api.POST('/task-reports/{reportId}/take-over', p(id, key))),
  opinion: async (id: string, key: string, text: string) => take(await api.POST('/task-reports/{reportId}/opinion', { ...p(id, key), body: { text } })),
  reject: async (id: string, key: string, reason: string) => take(await api.POST('/task-reports/{reportId}/reject', { ...p(id, key), body: { reason } })),
  recheck: async (id: string, key: string, assigneeId: string, note: string) =>
    take(await api.POST('/task-reports/{reportId}/recheck', { ...p(id, key), body: { assigneeId, ...(note && { note }) } })),
  /** Сотрудники службы, где заявка сейчас: служба отчёта могла быть другой. */
  whoCanRecheck: async (taskId: string) =>
    loadWorkload(take(await api.GET('/tasks/{taskId}', { params: { path: { taskId } } })).serviceId),
  accept: async (id: string, key: string, currentWork?: CurrentWork) =>
    take(await api.POST('/task-reports/{reportId}/accept', { ...p(id, key), body: currentWork ? { currentWork } : {} })),
};
