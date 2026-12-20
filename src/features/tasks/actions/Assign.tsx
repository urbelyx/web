import { useState } from 'react';
import type { Task } from '../../../api/types';
import { plural } from '../format';
import { isOpen } from '../model';
import type { TasksState } from '../useTasks';
import { actions } from './run';
import { useRun } from './useRun';

// Кому отдать: сотрудники службы заявки и сколько у каждого открытых заявок.
export function Assign({ t, st, onDone, onBack }: { t: Task; st: TasksState; onDone: (text: string) => void; onBack: () => void }) {
  const people = (st.dir.data?.people ?? []).filter((p) => p.active && p.memberships.some((m) => m.serviceId === t.serviceId));
  const load = (id: string) => st.all.filter((x) => x.assigneeId === id && isOpen(x) && x.status !== 'done').length;
  const [who, setWho] = useState(people.find((p) => p.id !== t.assigneeId)?.id ?? '');
  const r = useRun(() => void st.tasks.reload());
  if (!people.length) return <div className="note">В службе «{st.names.service(t.serviceId)}» нет сотрудников. <button className="lnk" onClick={onBack}>Назад</button></div>;
  return (
    <>
      <b>Кому отдать</b>
      <div className="opts" role="radiogroup">
        {people.map((p) => {
          const n = load(p.id);
          return (
            <label key={p.id}><input type="radio" name="who" checked={who === p.id} onChange={() => setWho(p.id)} /> {p.name}
              <small>{n} {plural(n, 'заявка', 'заявки', 'заявок')}</small></label>
          );
        })}
      </div>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <div className="row">
        <button className="btn main" disabled={!who || r.busy} onClick={() => void r.run((k) => actions.assign(t, k, who), () => onDone(`Отдано: ${st.names.person(who)}`))}>Отдать</button>
        <button className="btn" onClick={onBack}>Не отдавать</button>
      </div>
    </>
  );
}
