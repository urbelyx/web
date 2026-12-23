import { useState } from 'react';
import { outages, type Outage } from '../../api/outages';
import type { Task } from '../../api/types';
import { useLoad } from '../../app/useLoad';
import { useRun } from '../tasks/actions/useRun';
import { flat, plural, when } from '../tasks/format';

const reports = (n: number) => `${n} ${plural(n, 'обращение', 'обращения', 'обращений')}`;

// Обращения, которые совпали с отключением: подтвердить связь сразу у нескольких или отправить на ремонт. Каждое остаётся отдельным.
export function Reports({ o, canLink, canRepair, onDone }: { o: Outage; canLink: boolean; canRepair: boolean; onDone: (text: string) => void }) {
  const data = useLoad(() => outages.waiting(o.id), 30_000);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [bad, setBad] = useState<string[]>([]);
  const r = useRun();
  const list = data.data?.items ?? [];
  const chosen = list.filter((t) => !off.has(t.id));
  const toggle = (id: string) => setOff((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const after = (text: string) => { void data.reload(); onDone(text); };
  const link = () => r.run(async () => {
    const res = await outages.link(o.id, chosen.map((t) => t.id));
    setBad(res.filter((x) => !x.linked).map((x) => `№${list.find((t) => t.id === x.taskId)?.number}: ${x.message ?? 'не вышло'}`));
    const n = res.filter((x) => x.linked).length;
    if (n) after(`Связано с отключением: ${reports(n)}`);
  }, () => undefined);
  const repair = (t: Task) => r.run(async (key) => { await outages.repair(t, key); }, () => after(`№${t.number} отправлена на ремонт`));
  if (!list.length && !o.reports.linked) return null;
  return (
    <div className="photos reports">
      <h3>Обращения жителей</h3>
      {list.length > 0 && (
        <>
          <p className="dim small">Ждут проверки. Подтверждённые закроются как отключение, ремонтом не считаются.</p>
          <div className="opts">
            {list.map((t) => (
              <label key={t.id}><input type="checkbox" disabled={!canLink} checked={!off.has(t.id)} onChange={() => toggle(t.id)} />
                <span><b>№{t.number}</b> · {when(t.receivedAt, data.at ?? 0)}<br />{[t.address.text, flat(t.address.premise)].filter(Boolean).join(', ')}{t.description && <><br /><span className="dim">{t.description.slice(0, 120)}</span></>}</span>
                {canRepair && <button className="lnk" disabled={r.busy} onClick={(e) => { e.preventDefault(); void repair(t); }}>На ремонт</button>}
              </label>
            ))}
          </div>
          {canLink && <button className="btn sm main" disabled={!chosen.length || r.busy} onClick={() => void link()}>Подтвердить связь: {chosen.length}</button>}
        </>
      )}
      {(r.error || bad.length > 0) && <div className="note" role="alert">{r.error || bad.join('; ')}</div>}
      {o.reports.linked > 0 && <p className="small">Подтверждено: {reports(o.reports.linked)}</p>}
    </div>
  );
}
