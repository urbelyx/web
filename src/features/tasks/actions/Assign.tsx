import { useEffect, useState } from 'react';
import { loadWorkload } from '../../../api/load';
import type { Task } from '../../../api/types';
import { plural } from '../format';
import type { TasksState } from '../useTasks';
import { actions } from './run';
import { useRun } from './useRun';

interface Worker { id: string; name: string; onDuty: boolean | null; open: number; overdue?: number; away?: string }
const until = (iso?: string | null) => (iso ? ` до ${new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}` : '');
const AWAY: Record<string, string> = { vacation: 'в отпуске', sick: 'на больничном', business_trip: 'в командировке', day_off: 'отгул', other: 'отсутствует' };

// Нагрузку считает ядро (дежурные первыми). Если ядро её не отдало — сотрудники службы из справочника.
function useWorkers(t: Task, st: TasksState): Worker[] | null {
  const [list, setList] = useState<Worker[] | null>(null);
  useEffect(() => {
    let live = true;
    const fallback = () => (st.dir.data?.people ?? []).filter((p) => p.active && p.memberships.some((m) => m.serviceId === t.serviceId))
      .map((p) => ({ id: p.id, name: p.name, onDuty: null, open: st.all.filter((x) => x.assigneeId === p.id && (x.status === 'assigned' || x.status === 'in_progress')).length }));
    loadWorkload(t.serviceId).then(
      (items) => { if (live) setList(items.map((w) => ({ id: w.personId, name: w.name, onDuty: w.onDuty, open: w.open, overdue: w.overdue,
        away: w.offline ? 'не на связи' : w.absent ? `${AWAY[w.absenceKind ?? 'other'] ?? 'отсутствует'}${until(w.absentUntil)}` : undefined }))); },
      () => { if (live) setList(fallback()); },
    );
    return () => { live = false; };
  }, [t.serviceId, st.dir.data, st.all]);
  return list;
}

// Кому отдать: сотрудники службы заявки, на смене ли и сколько у каждого открытых заявок.
export function Assign({ t, st, onDone, onBack }: { t: Task; st: TasksState; onDone: (text: string) => void; onBack: () => void }) {
  const people = useWorkers(t, st);
  const [pick, setPick] = useState('');
  const r = useRun(() => void st.tasks.reload());
  if (!people) return <div className="dim">Загружается список сотрудников…</div>;
  if (!people.length) return <div className="note">В службе «{st.names.service(t.serviceId) || t.serviceName}» нет сотрудников. <button className="lnk" onClick={onBack}>Назад</button></div>;
  const who = pick || (people.find((p) => p.id !== t.assigneeId && !p.away)?.id ?? '');
  const name = people.find((p) => p.id === who)?.name ?? '';
  return (
    <>
      <b>Кому отдать</b>
      <div className="opts" role="radiogroup">
        {people.map((p) => (
          <label key={p.id}><input type="radio" name="who" checked={who === p.id} onChange={() => setPick(p.id)} /> {p.name}
            {p.onDuty && <span className="duty">на смене</span>}{p.away && <span className="away">{p.away}</span>}
            <small>{p.open} {plural(p.open, 'заявка', 'заявки', 'заявок')}{p.overdue ? <span className="t-late">, просрочено {p.overdue}</span> : null}</small></label>
        ))}
      </div>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <div className="row">
        <button className="btn main" disabled={!who || r.busy} onClick={() => void r.run((k) => actions.assign(t, k, who), () => onDone(`Отдано: ${name}`))}>Отдать</button>
        <button className="btn" onClick={onBack}>Не отдавать</button>
      </div>
    </>
  );
}
