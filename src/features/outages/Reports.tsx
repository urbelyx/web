import { useState } from 'react';
import { outages, type Outage } from '../../api/outages';
import type { Task } from '../../api/types';
import { useLoad } from '../../app/useLoad';
import { useSettled } from '../../ui/useSettled';
import { useRun } from '../tasks/actions/useRun';
import { LinkSkip, type Refusal } from './LinkSkip';
import { flat, plural, when } from '../tasks/format';

const reports = (n: number) => `${n} ${plural(n, 'обращение', 'обращения', 'обращений')}`;

// Обращения, которые совпали с отключением: подтвердить связь сразу у нескольких или отправить на ремонт. Каждое остаётся отдельным.
export function Reports({ o, canLink, canRepair, onDone }: { o: Outage; canLink: boolean; canRepair: boolean; onDone: (text: string) => void }) {
  const data = useLoad(() => outages.waiting(o.id), 30_000);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [bad, setBad] = useState<Refusal[]>([]);
  const r = useRun();
  const list = data.data?.items ?? [];
  const moving = useSettled(data.data ? o.id : '', list.map((t) => t.id).join('|'));
  const chosen = list.filter((t) => !off.has(t.id));
  const toggle = (id: string) => setOff((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const after = (text: string) => { void data.reload(); onDone(text); };
  const link = (chose: Task[], seen?: { note: string; version: number }) => r.run(async () => {
    const ids = chose.map((t) => t.id);
    const res = await outages.link(o.id, ids, seen);
    const skipped = res.filter((x) => !x.linked).map((x) => ({ ...x, version: chose.find((t) => t.id === x.taskId)!.version }));
    setBad((old) => [...old.filter((x) => !ids.includes(x.taskId)), ...skipped]);
    // Пропущенные снимаем с отметки: следующее нажатие не отправит их снова.
    setOff((s) => new Set([...s, ...skipped.map((x) => x.taskId)]));
    const n = res.filter((x) => x.linked).length;
    // И при отказе: житель мог дописать — показать заявку нынешней.
    if (!n) void data.reload();
    else after(`Связано с отключением: ${reports(n)}`);
  }, () => undefined);
  const skipOf = (t: Task) => bad.find((x) => x.taskId === t.id);
  const missed = list.filter(skipOf).length;
  const repair = (t: Task) => r.run(async (key) => { await outages.repair(t, key); }, () => after(`№${t.number} отправлена на ремонт`));
  if (!list.length && !o.reports.linked) return null;
  return (
    <div className={moving ? 'photos reports moving' : 'photos reports'}>
      <h3>Обращения жителей</h3>
      {list.length > 0 && (
        <>
          <p className="dim small">Ждут проверки. Подтверждённые закроются как отключение, ремонтом не считаются.</p>
          <div className="opts">
            {list.map((t) => (
              <div key={t.id}><label><input type="checkbox" disabled={!canLink} checked={!off.has(t.id)} onChange={() => toggle(t.id)} />
                <span><b>№{t.number}</b> · {when(t.receivedAt, data.at ?? 0)}{t.residentWaiting && <> · <a href={`#/tasks/${t.id}`} className="need">житель написал</a></>}<br />{[t.address.text, flat(t.address.premise)].filter(Boolean).join(', ')}{t.description && <><br /><span className="dim">{t.description.slice(0, 120)}</span></>}</span>
                {canRepair && <button className="lnk" disabled={r.busy} onClick={(e) => { e.preventDefault(); void repair(t); }}>На ремонт</button>}
              </label>
              {skipOf(t) && <LinkSkip r={skipOf(t)!} t={t} busy={r.busy} onNote={(note) => void link([t], { note, version: skipOf(t)!.version })} />}</div>
            ))}
          </div>
          {canLink && <button className="btn sm main" disabled={!chosen.length || r.busy} onClick={() => void link(chosen)}>Подтвердить связь: {chosen.length}</button>}
        </>
      )}
      {missed > 0 && <p className="small">Не связано: {reports(missed)}, причина у каждого в списке.</p>}
      {r.error && <div className="note" role="alert">{r.error}</div>}
      {o.reports.linked > 0 && <p className="small">Подтверждено: {reports(o.reports.linked)}</p>}
    </div>
  );
}
