import { useEffect, useState } from 'react';
import { reports, type TaskReport } from '../../../api/reports';
import type { Task } from '../../../api/types';
import { useLoad } from '../../../app/useLoad';
import { plural, when } from '../format';
import { HOLD, incomplete, STATE } from './text';

/** Отчёты, которые ждут работника или решения. Стоят над списком, пока не разобраны: сама заявка может быть уже в другой службе. */
export function WaitingReports({ tick, onOpen }: { tick: number; onOpen: (id: string) => void }) {
  const data = useLoad(reports.waiting, 60_000);
  const [open, setOpen] = useState(false);
  const { reload } = data;
  useEffect(() => { if (tick) void reload(); }, [tick, reload]);
  const list = data.data ?? [];
  if (!list.length) return null;
  const now = data.at ?? 0;
  const mine = list.filter((r) => r.allowed.includes('accept')).length;
  return (
    <div className="alert warn undel" role="status">
      <span><b>Отчёты с телефонов ждут:</b> {list.length} {plural(list.length, 'отчёт', 'отчёта', 'отчётов')}{mine > 0 && `, ждут вашего решения: ${mine}`}.</span>
      <button className="btn" onClick={() => setOpen(!open)}>{open ? 'Скрыть' : 'Показать'}</button>
      {open && <ul>{list.map((r) => <li key={r.id}>
        <div><b><button className="lnk" onClick={() => onOpen(r.id)}>Отчёт по №{r.taskNumber}</button></b><span className="dim"> · {[r.authorName, r.serviceName].filter(Boolean).join(', ')} · пришёл {when(r.receivedAt, now)}</span></div>
        <div>{STATE[r.state][0]}{r.holdReason && `. ${HOLD[r.holdReason]}`}{incomplete(r) && `. ${incomplete(r)}`}</div>
      </li>)}</ul>}
    </div>
  );
}

const SHOWN: TaskReport['state'][] = ['uploading', 'awaiting_worker', 'awaiting_review', 'accepted', 'rejected', 'replaced', 'recheck'];

/** Отчёты в карточке заявки, все версии. Обычный отчёт виден в «Ходе работы», второй раз его не показываем. */
export function CardReports({ t, now, tick, onOpen }: { t: Task; now: number; tick: number; onOpen: (id: string) => void }) {
  const [items, setItems] = useState<TaskReport[]>([]);
  useEffect(() => {
    let live = true;
    reports.ofTask(t.id).then((x) => { if (live) setItems(x.filter((r) => SHOWN.includes(r.state))); }, () => { if (live) setItems([]); });
    return () => { live = false; };
  }, [t.id, t.version, tick]);
  if (!items.length) return null;
  return (
    <div className="hist">
      <h3>Отчёты с телефона</h3>
      {items.map((r) => <div key={r.id}><span>{when(r.receivedAt, now)}</span>
        <span>{STATE[r.state][0]}{r.revision > 1 && `, версия ${r.revision}`} <span className="who">· {r.authorName ?? 'работник'}</span> <button className="lnk" onClick={() => onOpen(r.id)}>Открыть</button></span></div>)}
    </div>
  );
}
