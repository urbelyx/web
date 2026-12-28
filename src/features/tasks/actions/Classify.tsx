import { useMemo, useState } from 'react';
import type { Task } from '../../../api/types';
import type { Can } from '../../../app/rights';
import type { TasksState } from '../useTasks';
import { canAsk } from './Transfer';
import { ASK_WORK, isOtherWork, OTHER_WORK } from './ownService';
import { actions } from './run';
import { useRun } from './useRun';

// Заявка без вида работ: выбрать, что сделать, и передать. Службу подставляет ядро по своим правилам;
// поменять её можно здесь же. У кого право только в своей службе (мастер, начальник участка), заявка остаётся в ней.
export function Classify({ t, st, can, onDone }: { t: Task; st: TasksState; can: Can; onDone: (text: string) => void }) {
  const [q, setQ] = useState('');
  const [wt, setWt] = useState('');
  const everywhere = can.org('tasks.assign');
  const [svc, setSvc] = useState(everywhere ? '' : t.serviceId);
  const r = useRun(() => void st.tasks.reload());
  const types = useMemo(() => (st.dir.data?.workTypes ?? []).filter((w) => w.title.toLowerCase().includes(q.toLowerCase().trim())), [st.dir.data, q]);
  const chosen = st.dir.data?.workTypes.find((w) => w.id === wt);
  // Начальник двух служб тоже не переносит заявку сам: другая служба должна согласиться.
  const services = (st.dir.data?.services ?? []).filter((s) => (everywhere ? !s.isDefault : s.id === t.serviceId));
  const stop = !everywhere && isOtherWork(can, 'tasks.assign', chosen);
  const target = svc ? st.names.service(svc) : chosen?.serviceId ? st.names.service(chosen.serviceId) : '';
  const go = () => r.run((k) => actions.classify(t, k, wt, svc || undefined), () => onDone(everywhere ? `Передано${target ? `: ${target}` : ''}` : 'Вид работ указан'));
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
          {!everywhere && services.length < 2 ? <b>{target}</b> : <select value={svc} onChange={(e) => setSvc(e.target.value)} aria-label="Служба">
            {everywhere && <option value="">{chosen ? `по правилам${target ? ` (${target})` : ''}` : 'по правилам'}</option>}
            {services.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
          </select>}
        </p>
        {stop && <div className="note" role="status">{canAsk(t, can) ? ASK_WORK : OTHER_WORK}</div>}
      </div>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <button className="btn main" disabled={!wt || stop || r.busy} onClick={() => void go()}>{r.busy ? 'Передаём…' : !wt ? 'Выберите вид работ' : everywhere ? `Передать${target ? `: ${target}` : ''}` : 'Сохранить вид работ'}</button>
    </>
  );
}
