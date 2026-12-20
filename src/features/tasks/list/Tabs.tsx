import { TAB_TITLE } from '../model';
import type { TasksState } from '../useTasks';

const HOT = new Set(['need', 'emg', 'late']);

export function Tabs({ st }: { st: TasksState }) {
  return (
    <div className="tabs" role="tablist">
      {st.tabs.map((k) => {
        const c = st.count(k);
        return (
          <button key={k} role="tab" aria-selected={st.tab === k} className={st.tab === k ? 'on' : ''} onClick={() => st.setTab(k)}>
            {TAB_TITLE[k]}<i className={HOT.has(k) && c ? 'hot' : ''}>{c}</i>
          </button>
        );
      })}
    </div>
  );
}
