import { useSettled } from '../../../ui/useSettled';
import { isEmergency } from '../model';
import type { TasksState } from '../useTasks';

/**
 * Список обновился сам, и под пальцем могла оказаться соседняя заявка: авария и просрочка уходят вверх, сверху появляются полосы.
 * chosen — заявку открыл человек. Пока нет, справа показана первая из списка, и вместе со списком меняется сама карточка.
 */
export function useMoving(st: TasksState, chosen: boolean, above: number): { content: string; list: string } {
  const place = st.tasks.data ? JSON.stringify([st.tab, st.filters, st.q, st.searching]) : '';
  const rows = st.list.slice(0, 200).map((t) => `${t.id}${isEmergency(t) ? '!' : ''}`).join('|');
  const moving = useSettled(place, `${rows}#${st.count('emg')}#${above}#${st.tasks.error != null}`);
  return { content: moving && !chosen ? 'content moving' : 'content', list: moving ? 'mainc moving' : 'mainc' };
}
