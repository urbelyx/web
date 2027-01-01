import { whoIsAway, type Away } from './away';
import { admin } from '../../api/admin';
import { api } from '../../api/client';
import { staff } from '../../api/staff';
import type { Task } from '../../api/types';

/** Кто сейчас отсутствует: отпуск и больничный, «не на связи», отключённые. */
export async function loadAway(): Promise<Away[]> {
  const now = Date.now();
  const [people, absences] = await Promise.all([admin.people(), staff.absences(new Date(now).toISOString(), new Date(now + 1000).toISOString())]);
  return whoIsAway(people, absences, now);
}

/** Заявки, которые отданы человеку или начаты им. Берём из ядра заново: список на экране мог отстать. */
export async function loadHeld(personId: string): Promise<Task[]> {
  const r = await api.GET('/tasks', { params: { query: { assigneeId: personId, status: ['assigned', 'in_progress'], limit: 200, total: false } } });
  if (r.error !== undefined || !r.data) throw r.error ?? new Error('empty');
  return r.data.items;
}
