import { api } from './client';
import type { components } from './schema.d';

// Отсутствия сотрудников и журнал действий (договор 0.12.0).
type S = components['schemas'];
export type Absence = S['Absence'];
export type AbsenceKind = S['AbsenceKind'];
export type JournalItem = S['JournalItem'];
export type JournalQuery = { actorId?: string; action?: string; taskNumber?: number; from?: string; to?: string; cursor?: string };

function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}

export const KIND: Record<AbsenceKind, string> = { vacation: 'Отпуск', sick: 'Больничный', business_trip: 'Командировка', day_off: 'Отгул', other: 'Другое' };
/** Причину ядро отдаёт не всем: кому она не видна, показываем «Отсутствует». */
export const kindWord = (kind: AbsenceKind | undefined): string => (kind ? KIND[kind] : 'Отсутствует');

export const staff = {
  absences: async (from: string, to: string): Promise<Absence[]> => take(await api.GET('/absences', { params: { query: { from, to } } })).items,
  addAbsence: async (body: S['AbsenceCreate']): Promise<void> => { take(await api.POST('/absences', { body })); },
  /** Продлить или закончить раньше: меняется конец той же записи. */
  moveAbsenceEnd: async (absenceId: string, expectedEndsAt: string, endsAt: string): Promise<void> => {
    const r = await api.PATCH('/absences/{absenceId}', { params: { path: { absenceId } }, body: { endsAt, expectedEndsAt } });
    // Тот же код у заявок значит «изменили заявку»; здесь изменили срок.
    if ((r.error as { code?: unknown } | undefined)?.code === 'stale_version') throw { code: 'end_changed' };
    take(r);
  },
  removeAbsence: async (absenceId: string): Promise<void> => {
    const r = await api.DELETE('/absences/{absenceId}', { params: { path: { absenceId } } });
    if (r.error !== undefined) throw r.error;
  },
  journal: async (q: JournalQuery) => take(await api.GET('/journal', { params: { query: { ...q, limit: 100 } } })),
};
