import { api } from './client';
import type { components } from './schema';
import type { Task } from './types';

// Что сейчас происходит по адресу: заявки всех служб и отключения. Что можно показать, решает ядро.
type S = components['schemas'];
export type HouseNow = S['HouseNow'];
export type HouseNowTask = S['HouseNowTask'];
export type HouseNowOutage = S['HouseNowOutage'];

function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}

export const houseNow = async (houseId: string): Promise<HouseNow> => take(await api.GET('/houses/{houseId}/now', { params: { path: { houseId } } }));
/** Одна заявка — когда её ещё нет в загруженном списке. */
export const taskById = async (taskId: string): Promise<Task> => take(await api.GET('/tasks/{taskId}', { params: { path: { taskId } } }));
