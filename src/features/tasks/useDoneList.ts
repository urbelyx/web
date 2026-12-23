import { useEffect, useState } from 'react';
import { loadHistory } from '../../api/load';
import type { Task } from '../../api/types';
import { acceptOrder } from './model';
import type { TasksState } from './useTasks';

const AT_ONCE = 4;

/** Когда работу сдали. В самой заявке этого времени нет, берём из истории: один запрос на заявку, пока она не изменилась. */
function useDoneAt(list: Task[]): Record<string, string | null> {
  const [known, setKnown] = useState<Record<string, string | null>>({});
  const want = list.map((t) => `${t.id}:${t.version}`).filter((k) => !(k in known)).slice(0, AT_ONCE).join();
  useEffect(() => {
    if (!want) return;
    let live = true;
    void Promise.all(want.split(',').map(async (k): Promise<[string, string | null]> => {
      const items = await loadHistory(k.split(':')[0]!).catch(() => []);
      return [k, items.filter((h) => h.action === 'complete').at(-1)?.at ?? null];
    })).then((got) => { if (live) setKnown((x) => ({ ...x, ...Object.fromEntries(got) })); });
    return () => { live = false; };
  }, [want]);
  return known;
}

export type DoneAt = (t: Task) => string | null | undefined;

/** Вкладка приёмки: порядок по ожиданию. Пока не всё время известно, порядок прежний, чтобы строки не прыгали. */
export function useDoneList(st: TasksState): { st: TasksState; doneAt: DoneAt; on: boolean } {
  const on = st.tab === 'done' && !st.searching;
  const known = useDoneAt(on ? st.list : []);
  const doneAt: DoneAt = (t) => known[`${t.id}:${t.version}`];
  const ready = on && st.list.every((t) => doneAt(t) !== undefined);
  return { st: ready ? { ...st, list: acceptOrder(st.list, doneAt) } : st, doneAt, on };
}
