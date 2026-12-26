import { useState } from 'react';
import { errorText } from '../../api/errors';
import { signals, type Signal, type SignalDanger } from '../../api/signals';
import type { Task } from '../../api/types';
import { useLoad } from '../../app/useLoad';
import { Case, Report } from './Case';
import { after, canSplit, doubt, keyOf, named, numbers, ofTask, order, others, together, type Side } from './oneDanger';
import { dangerText } from './texts';

export interface FormProps {
  s: Signal;
  t: Task;
  busy: boolean;
  onNo: () => void;
}
const CHANGED = 'Пока вы выбирали, опасности изменились. Посмотрите и выберите заново.';

function Finish({ hint, yes, ready, busy, onYes, onNo }: { hint: string; yes: string; ready: boolean; busy: boolean; onYes: (reason: string) => void; onNo: () => void }) {
  const [reason, setReason] = useState('');
  return <>
    <textarea rows={2} maxLength={1000} aria-label="Основание" placeholder={hint} value={reason} onChange={(e) => setReason(e.target.value)} />
    <button className="btn sm warn" disabled={busy || !ready || !reason.trim()} onClick={() => onYes(reason.trim())}>{yes}</button>
    <button className="btn sm" disabled={busy} onClick={onNo}>Нет</button>
  </>;
}

/** Опасностей в аварии несколько — сначала человек называет, о какой речь. */
function Which({ list, on, onPick }: { list: SignalDanger[]; on: string; onPick: (key: string) => void }) {
  if (list.length < 2) return null;
  return <fieldset><legend>О какой опасности речь?</legend>
    {list.map((d) => <label key={d.id}><input type="radio" name="mine" checked={on === keyOf(d)} onChange={() => onPick(keyOf(d))} /><span>{dangerText(d)}</span></label>)}
  </fieldset>;
}

function Outcome({ a, b }: { a: Side; b: Side }) {
  const plan = order(a, b);
  const why = doubt(a.d, b.d);
  return <div className="note">
    {why && <p><b>{why}</b></p>}
    <p>Станет одной опасностью: {dangerText(together(plan))}. Снимут её один раз сразу для заявок {numbers(a.d, b.d)}. Если на деле опасностей две, о второй забудут.</p>
    {after(plan).map((x) => <p key={x}>{x}</p>)}
  </div>;
}

/** «Это одна опасность»: обе видны целиком, со всеми заявками; за человека ничего не отмечено. */
export function MergeForm({ s, t, busy, onNo, onYes }: FormProps & { onYes: (from: SignalDanger, into: SignalDanger, reason: string) => void }) {
  const house = t.address.houseId;
  const data = useLoad(async () => ({ list: await signals.list({ scope: 'all' }), tasks: house ? await signals.houseTasks(house) : [] }), 10_000, !!house);
  const [mine, setMine] = useState('');
  const [pick, setPick] = useState('');
  if (!house) return <><p>У заявки не определён дом. Сначала исправьте адрес: объединять можно только в одном доме.</p><button className="btn sm" onClick={onNo}>Понятно</button></>;
  if (!data.data) return data.error != null ? <><p className="t-late" role="alert">{errorText(data.error)}</p><button className="btn sm" onClick={() => void data.reload()}>Повторить</button><button className="btn sm" onClick={onNo}>Закрыть</button></> : <p className="dim">Загружается…</p>;
  const { list, tasks } = data.data;
  const own = list.find((x) => x.id === s.id) ?? s;
  const all = ofTask(named(own), t.id);
  const d = all.length > 1 ? all.find((x) => keyOf(x) === mine) : all[0];
  const near = d ? others(d, list, new Set(tasks.map((x) => x.id))) : [];
  // Выбор держится за состав обеих: изменилась любая — выбирают заново.
  const chosen = d ? near.find((x) => pick === `${keyOf(d)}+${keyOf(x.d)}`) : undefined;
  const now = data.at ?? 0;
  const yes = (reason: string) => { if (!d || !chosen) return; const { from, into } = order({ s: own, d }, chosen); onYes(from.d, into.d, reason); };
  return <>
    <Which list={all} on={mine} onPick={(k) => { setMine(k); setPick(''); }} />
    {d && <Case d={d} tasks={tasks} now={now} />}
    {d && !near.length && <p>Другой такой опасности в этом доме нет, объединять не с чем.</p>}
    {d && near.length > 0 && <fieldset><legend>С какой опасностью это одно и то же?</legend>
      {near.map((x) => { const key = `${keyOf(d)}+${keyOf(x.d)}`; return <label key={x.d.id}><input type="radio" name="other" checked={pick === key} onChange={() => setPick(key)} /><Case d={x.d} tasks={tasks} now={now} /></label>; })}
    </fieldset>}
    {((mine && !d) || (pick && !chosen)) && <p className="t-late" role="alert">{CHANGED}</p>}
    {d && chosen && <Outcome a={{ s: own, d }} b={chosen} />}
    {near.length > 0 ? <Finish hint="Кто и как убедился, что это одно и то же. Без телефонов и имён жителей" yes="Да, объединить" ready={!!chosen} busy={busy} onYes={yes} onNo={onNo} />
      : <button className="btn sm" onClick={onNo}>Закрыть</button>}
  </>;
}

/** «Это разные опасности»: человек отмечает, какие обращения о другой. */
export function SplitForm({ s, t, now, busy, onNo, onYes }: FormProps & { now: number; onYes: (d: SignalDanger, reports: string[], reason: string) => void }) {
  const house = t.address.houseId;
  const tasks = useLoad(() => signals.houseTasks(house!), 0, !!house).data ?? [t];
  const all = ofTask(canSplit(s), t.id);
  const [mine, setMine] = useState('');
  const [on, setOn] = useState<{ key: string; ids: string[] }>({ key: '', ids: [] });
  const d = all.length > 1 ? all.find((x) => keyOf(x) === mine) : all[0];
  const ids = d && on.key === keyOf(d) ? on.ids : [];
  const flip = (key: string, id: string) => setOn({ key, ids: ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id] });
  const everything = !!d && ids.length === d.reports.length;
  return <>
    <Which list={all} on={mine} onPick={setMine} />
    {d && <fieldset><legend>{dangerText(d)}. Какие обращения о другой опасности?</legend>
      {d.reports.map((r) => <label key={r.id}><input type="checkbox" checked={ids.includes(r.id)} onChange={() => flip(keyOf(d), r.id)} /><Report r={r} tasks={tasks} now={now} /></label>)}
    </fieldset>}
    {((mine && !d) || (on.ids.length > 0 && !ids.length && on.key !== (d ? keyOf(d) : ''))) && <p className="t-late" role="alert">{CHANGED}</p>}
    {everything && <p>Отметьте не все: у прежней опасности должно остаться хотя бы одно обращение.</p>}
    {ids.length > 0 && !everything && <p className="note">Отмеченное станет отдельной опасностью. О ней сразу позовут всех, как о новой, и снимать её нужно отдельно.</p>}
    <Finish hint="Почему это другая опасность. Без телефонов и имён жителей" yes="Да, разделить" ready={ids.length > 0 && !everything} busy={busy} onYes={(reason) => { if (d) onYes(d, ids, reason); }} onNo={onNo} />
  </>;
}
