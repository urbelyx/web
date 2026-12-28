import { acceptOrder } from './model';
import type { TasksState } from './useTasks';

/** Вкладка приёмки: порядок по ожиданию. */
export function useDoneList(st: TasksState): { st: TasksState; on: boolean } {
  const on = st.tab === 'done' && !st.searching;
  return { st: on ? { ...st, list: acceptOrder(st.list) } : st, on };
}
