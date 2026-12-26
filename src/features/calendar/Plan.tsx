import { useState } from 'react';
import { admin } from '../../api/admin';
import { errorText } from '../../api/errors';
import type { DutyShift, Service } from '../../api/types';
import { useLoad } from '../../app/useLoad';
import { plural } from '../tasks/format';
import { useRun } from '../tasks/actions/useRun';
import { dayAfter, dayTitle, dm, midnight } from './days';
import { loadPerson } from './load';
import { planOf, repeatDays, untilOf, type Planned, type Repeat } from './repeat';
import { hours } from './rows';

const DAY = 86_400_000;
const shiftsText = (n: number) => `${n} ${plural(n, 'смена', 'смены', 'смен')}`;
const daysText = (n: number) => `${n} ${plural(n, 'день', 'дня', 'дней')}`;
const WHY = { away: 'в этот день сотрудник отсутствует', busy: 'уже стоит смена' };
const monthOf = (date: string) => new Date(`${date}T00:00`).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' }).replace(' г.', '');

/** Дни будущего графика. Нажали на день — его не ставим: так снимают праздники. */
function Preview({ plan, off, onToggle }: { plan: Planned[]; off: Set<string>; onToggle: (date: string) => void }) {
  return <div className="pdays" role="group" aria-label="Какие дни получатся">{[...new Set(plan.map((p) => monthOf(p.date)))].map((m) => (
    <div key={m}><div className="dim small">{m}</div><div className="pl">{plan.filter((p) => monthOf(p.date) === m).map((p) => {
      const n = Number(p.date.slice(8));
      const title = dayTitle(midnight(p.date));
      return p.skip ? <span key={p.date} className={`pd ${p.skip}`} title={`${title}: ${WHY[p.skip]}`}>{n}</span>
        : <button key={p.date} type="button" className={`pd ${off.has(p.date) ? 'no' : 'on'}`} aria-pressed={!off.has(p.date)} aria-label={title} title={title} onClick={() => onToggle(p.date)}>{n}</button>;
    })}</div></div>
  ))}</div>;
}

function Summary({ plan, chosen, repeat }: { plan: Planned[]; chosen: Planned[]; repeat: Repeat }) {
  const count = (s: Planned['skip']) => plan.filter((p) => p.skip === s).length;
  const skipped = [count('away') && `${daysText(count('away'))} отсутствия`, count('busy') && `${daysText(count('busy'))}, где смена уже стоит`].filter(Boolean).join(' и ');
  const minutes = chosen.reduce((s, p) => s + (Date.parse(p.endsAt) - Date.parse(p.startsAt)) / 60_000, 0);
  return <p className="small"><b>{chosen.length ? `${shiftsText(chosen.length)}, ${hours(minutes)} ч.` : 'Ставить нечего.'}</b>{skipped && ` Пропустим ${skipped}.`}
    {' '}Лишний день снимается нажатием.{repeat === 'work' && ' Праздники программа не знает, снимите их сами.'}</p>;
}

interface PlanProps { services: Service[]; service: string; personId: string; date: string; repeat: Repeat; times: { start: string; end: string }; onDone: (text: string) => void }

/** Смены вперёд: сначала видно, какие дни получатся, потом они ставятся все разом. */
export function PlanForm(p: PlanProps) {
  const [picked, setPicked] = useState('');
  const [off, setOff] = useState<Set<string>>(new Set());
  const max = untilOf(p.date, 3);
  const until = picked && picked >= p.date && picked <= max ? picked : untilOf(p.date, 1);
  // Занятые дни нужны за все три месяца, а календарь показывает один: загружаем сразу весь срок (key у формы — человек и день).
  const own = useLoad(() => loadPerson(p.services, p.personId, new Date(midnight(p.date) - DAY).toISOString(), new Date(dayAfter(max) + DAY).toISOString()));
  const r = useRun();
  const plan = own.data ? planOf(repeatDays(p.date, until, p.repeat), p.times, own.data, own.at ?? 0) : [];
  const chosen = plan.filter((x) => !x.skip && !off.has(x.date));
  const toggle = (d: string) => setOff((s) => { const n = new Set(s); if (!n.delete(d)) n.add(d); return n; });
  const save = async () => {
    const res = await admin.planShifts(p.service, p.personId, chosen.map(({ startsAt, endsAt }) => ({ startsAt, endsAt })));
    const now = res.created + res.same;
    p.onDone(now === chosen.length ? `Поставлено: ${shiftsText(now)}` : `Поставлено: ${shiftsText(now)} из ${chosen.length}. Остальные дни уже заняты`);
  };
  return <>
    <label>Ставить по (включительно)<input type="date" value={until} min={p.date} max={max} onChange={(e) => setPicked(e.target.value)} /></label>
    {!own.data && !own.error && <p className="dim">Смотрю, какие дни свободны…</p>}
    {own.error != null && <p className="t-late" role="alert">{errorText(own.error)} <button className="lnk" onClick={() => void own.reload()}>Повторить</button></p>}
    {own.data && <><Preview plan={plan} off={off} onToggle={toggle} /><Summary plan={plan} chosen={chosen} repeat={p.repeat} /></>}
    {r.error && <p className="t-late" role="alert">{r.error}</p>}
    <button className="btn main" disabled={!chosen.length || r.busy} onClick={() => void r.run(save, () => undefined)}>{chosen.length ? `Поставить ${chosen.length} ${plural(chosen.length, 'смену', 'смены', 'смен')}` : 'Поставить смены'}</button>
  </>;
}

/** Убрать эту и все следующие смены сотрудника в службе. Сначала показываем сколько, убираем ровно их. */
export function RemoveAhead({ s, now, onDone }: { s: DutyShift; now: number; onDone: (text: string) => void }) {
  const [list, setList] = useState<DutyShift[] | null>(null);
  const r = useRun();
  const from = Math.max(Date.parse(s.startsAt), now);
  const find = async () => {
    const all = await admin.duty(s.serviceId, new Date(from).toISOString(), new Date(from + 366 * DAY).toISOString());
    setList(all.filter((x) => x.personId === s.personId && Date.parse(x.startsAt) >= Date.parse(s.startsAt) && Date.parse(x.startsAt) > now).slice(0, 500));
  };
  const drop = async () => { const { removed } = await admin.removeShifts(s.serviceId, s.personId, list!.map((x) => x.id)); onDone(removed ? `Убрано: ${shiftsText(removed)}` : 'Эти смены уже убраны'); };
  const fail = r.error && <small className="t-late" role="alert">{r.error}</small>;
  if (!list) return <>{fail}<button className="btn sm" disabled={r.busy} onClick={() => void r.run(find, () => undefined)}>{Date.parse(s.startsAt) > now ? 'Убрать эту и все следующие' : 'Убрать все следующие'}</button></>;
  if (!list.length) return <p className="dim">Будущих смен в этой службе нет.</p>;
  return <div className="note">Убрать {list.length} {plural(list.length, 'смену', 'смены', 'смен')}: {dm(list[0]!.startsAt)}{list.length > 1 && ` — ${dm(list.at(-1)!.startsAt)}`}, в том числе поставленные по одной? Прошедшие и начатая останутся.
    {fail}<div className="row2"><button className="btn sm warn" disabled={r.busy} onClick={() => void r.run(drop, () => undefined)}>Да, убрать</button><button className="btn sm" onClick={() => setList(null)}>Нет</button></div></div>;
}
