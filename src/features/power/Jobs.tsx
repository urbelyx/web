import { errorText } from '../../api/errors';
import { day, power, type JobState, type PowerJob } from '../../api/power';
import { useLoad } from '../../app/useLoad';
import { useRun } from '../tasks/actions/useRun';

function Result({ j }: { j: PowerJob }) {
  const r = j.fieldWork.result;
  if (!r) return <span className="dim">{j.assigneeName ? `у ${j.assigneeName}` : 'ещё никому не отдана'}</span>;
  const label = j.fieldWork.outcomes.find((o) => o.code === r.outcome)?.label ?? r.outcome;
  return <span><b>{label}</b><small>{[r.meterReading && `показания ${r.meterReading}`, r.sealNumber && `пломба ${r.sealNumber}`, day(r.at)].filter(Boolean).join(' · ')}</small></span>;
}

// Электромонтёр сообщил результат — человек вносит его в СТЭК сам и отмечает здесь.
function Entered({ j, onDone }: { j: PowerJob; onDone: (t: string) => void }) {
  const r = useRun();
  if (j.fieldWork.enteredAt) return <span className="dim">внесено {day(j.fieldWork.enteredAt)}</span>;
  if (!j.fieldWork.result) return null;
  return <>
    {r.error && <small className="t-late" role="alert">{r.error}</small>}
    <button className="btn sm" disabled={r.busy} onClick={() => void r.run(async () => { await power.entered(j.taskId); }, () => onDone(`№${j.number}: отмечено, что внесено в СТЭК`))}>Внесено в СТЭК</button>
  </>;
}

export function Jobs({ state, onDone }: { state: JobState; onDone: (t: string) => void }) {
  const data = useLoad(() => power.jobs(state, 0));
  const d = data.data;
  const done = (t: string) => { onDone(t); void data.reload(); };
  return <>
    {data.error != null && <div className="err" role="alert">{errorText(data.error)}</div>}
    <table>
      <thead><tr><th style={{ width: 80 }}>№</th><th>Адрес</th><th style={{ width: 170 }}>Что</th><th style={{ width: 260 }}>Результат</th><th style={{ width: 170 }} /></tr></thead>
      <tbody>{!d ? <tr><td colSpan={5}><div className="empty">Загрузка…</div></td></tr> : !d.items.length ? <tr><td colSpan={5}><div className="empty"><b>Заявок нет</b></div></td></tr>
        : d.items.map((j) => (
          <tr key={j.taskId}>
            <td className="num">№{j.number}</td><td><b>{j.address}</b><small>{j.serviceName ?? ''} · выдана {day(j.createdAt)}</small></td>
            <td>{j.fieldWork.action}{j.fieldWork.allowedFrom && <small>можно с {day(j.fieldWork.allowedFrom)}</small>}</td>
            <td><Result j={j} /></td><td><Entered j={j} onDone={done} /></td>
          </tr>))}</tbody>
    </table>
    {d && d.total > d.items.length && <p className="dim pad0">Показаны первые {d.items.length} из {d.total}.</p>}
  </>;
}
