import { TAB_TITLE } from '../model';
import type { TasksState } from '../useTasks';

const HOT = new Set(['need', 'wrote', 'emg', 'late']);

export function Tabs({ st }: { st: TasksState }) {
  return (
    <div className="tabs" role="tablist">
      {st.tabs.map((k) => {
        const c = st.count(k);
        // Эта вкладка нужна, только когда есть кому отвечать.
        if (k === 'wrote' && !c && st.tab !== k) return null;
        return (
          <button key={k} role="tab" aria-selected={st.tab === k} className={st.tab === k ? 'on' : ''} onClick={() => st.setTab(k)}>
            {TAB_TITLE[k]}<i className={HOT.has(k) && c ? 'hot' : ''}>{c}</i>
          </button>
        );
      })}
    </div>
  );
}
