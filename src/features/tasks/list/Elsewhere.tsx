import type { ReactNode } from 'react';
import { elsewhere, TAB_TITLE } from '../model';
import type { TasksState } from '../useTasks';

/** Вкладка пуста. «Всё разобрано» пишем, только когда и в соседних вкладках никто не ждёт; иначе показываем, где ждут. */
export function Elsewhere({ st, none }: { st: TasksState; none: ReactNode }) {
  const more = elsewhere(st.tabs, st.tab, st.count);
  if (!more.length) return <>{none}</>;
  return <><b>В этой вкладке пусто, но заявки ждут</b>
    <span className="more">{more.map((k) => <button key={k} className="btn sm" onClick={() => st.setTab(k)}>{TAB_TITLE[k]}: {st.count(k)}</button>)}</span></>;
}
