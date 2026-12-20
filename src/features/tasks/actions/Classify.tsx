import { useMemo, useState } from 'react';
import type { Task } from '../../../api/types';
import type { TasksState } from '../useTasks';
import { actions } from './run';
import { useRun } from './useRun';

// Заявка без вида работ: выбрать, что сделать, и передать. Службу подставляет ядро по своим правилам;
// поменять её можно здесь же.
export function Classify({ t, st, onDone }: { t: Task; st: TasksState; onDone: (text: string) => void }) {
  const [q, setQ] = useState('');
  const [wt, setWt] = useState('');
  const [svc, setSvc] = useState('');
  const r = useRun(() => void st.tasks.reload());
  const types = useMemo(() => (st.dir.data?.workTypes ?? []).filter((w) => w.title.toLowerCase().includes(q.toLowerCase().trim())), [st.dir.data, q]);
  const chosen = st.dir.data?.workTypes.find((w) => w.id === wt);
  const services = (st.dir.data?.services ?? []).filter((s) => !s.isDefault);
  const target = svc ? st.names.service(svc) : chosen?.serviceId ? st.names.service(chosen.serviceId) : '';
  const go = () => r.run((k) => actions.classify(t, k, wt, svc || undefined), () => onDone(`Передано${target ? `: ${target}` : ''}`));
  return (
    <>
      <div className="pickwt">
        <h4>Что сделать</h4>
        <input placeholder="Найти вид работ" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Найти вид работ" />
        <div className="chips">
          {types.slice(0, q ? 12 : 8).map((w) => <button key={w.id} className={wt === w.id ? 'on' : ''} onClick={() => setWt(w.id)}>{w.title}</button>)}
          {!types.length && <span className="dim">Ничего не нашлось</span>}
        </div>
        <p>Служба:{' '}
          <select value={svc} onChange={(e) => setSvc(e.target.value)} aria-label="Служба">
            <option value="">{chosen ? `по правилам${target ? ` (${target})` : ''}` : 'по правилам'}</option>
            {services.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>
        </p>
      </div>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <button className="btn main" disabled={!wt || r.busy} onClick={() => void go()}>{r.busy ? 'Передаём…' : wt ? `Передать${target ? `: ${target}` : ''}` : 'Выберите вид работ'}</button>
    </>
  );
}
