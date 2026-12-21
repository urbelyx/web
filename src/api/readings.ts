import { api } from './client';
import type { components } from './schema.d';

// Показания жителей из бота и файл показаний (договор 0.31, право readings.manage). В учётную систему сами не пишем:
// файл скачивает сотрудник и проверяет на копии базы.
type S = components['schemas'];
export type Submission = S['MeterSubmission'];
export type SubmissionStatus = S['SubmissionStatus'];
export type ReadingsExport = S['ReadingsExport'];
const PAGE = 50;

function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}

export const readingsApi = {
  list: async (status: SubmissionStatus) => take(await api.GET('/meter-submissions', { params: { query: { status, limit: PAGE } } })),
  decide: async (id: string, action: 'accept' | 'reject') => {
    const p = { params: { path: { submissionId: id } } };
    return take(action === 'accept' ? await api.POST('/meter-submissions/{submissionId}/accept', p) : await api.POST('/meter-submissions/{submissionId}/reject', p));
  },
  exports: async () => take(await api.GET('/readings-exports', { params: { query: { limit: 20 } } })),
  build: async () => take(await api.POST('/readings-exports')),
  mark: async (id: string, to: 'checked' | 'discard', note: string) => {
    const p = { params: { path: { exportId: id } }, body: note.trim() ? { note: note.trim() } : {} };
    return take(to === 'checked' ? await api.POST('/readings-exports/{exportId}/checked', p) : await api.POST('/readings-exports/{exportId}/discard', p));
  },
  /** Скачать файл: без адреса в истории браузера. */
  download: async (e: ReadingsExport) => {
    const r = await api.GET('/readings-exports/{exportId}/file', { params: { path: { exportId: e.id } }, parseAs: 'blob' });
    if (r.error !== undefined || !r.data) throw r.error ?? new Error('empty');
    const url = URL.createObjectURL(r.data as Blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = e.fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
