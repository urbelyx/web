import { useState } from 'react';
import { admin } from '../../api/admin';
import { KIND, staff, type Absence, type AbsenceKind } from '../../api/staff';
import type { Person } from '../../api/types';
import type { Can } from '../../app/rights';
import { useRun } from '../tasks/actions/useRun';
import { dayAfter, dm, hm, lastDay, midnight, shiftTimes, ymd } from './days';
import { PlanForm } from './Plan';
import { REPEAT, type Repeat } from './repeat';
import type { Data } from './rows';

export interface Times { start: string; end: string }
interface Props { data: Data; can: Can; first: { personId: string; day: number; away: boolean }; times: Times; onTimes: (t: Times) => void; onShift: (text: string) => void; onAway: (a: Pick<Absence, 'personId' | 'kind' | 'startsAt' | 'endsAt'>) => void; onOpen: (a: Absence) => void }

/** Чьим графиком вправе заниматься: есть общая служба в охвате права. */
export const managed = (can: Can, p: Person) => can.org('duty.manage') || p.memberships.some((m) => can.in('duty.manage', m.serviceId));
const cross = (x: { startsAt: string; endsAt: string }, a: string, b: string) => Date.parse(x.startsAt) < Date.parse(b) && Date.parse(x.endsAt) > Date.parse(a);

function ShiftForm({ p, who, day }: { p: Props; who: Person | undefined; day: number }) {
  const services = p.data.services.filter((s) => who?.memberships.some((m) => m.serviceId === s.id) && p.can.in('duty.manage', s.id));
  const [svc, setSvc] = useState('');
  const [date, setDate] = useState(() => ymd(day));
  const [repeat, setRepeat] = useState<Repeat>('once');
  const { start, end } = p.times;
  // Сутки — это «до» того же часа. Время можно поправить: так же ставят дневную или ночную раз в четыре дня.
  const pick = (v: Repeat) => { setRepeat(v); if (v === 'day3') p.onTimes({ start, end: start }); };
  const r = useRun();
  const service = services.some((s) => s.id === svc) ? svc : services[0]?.id ?? '';
  const ok = !!who && !!service && !!date && !!start && !!end;
  const [a, b] = ok ? shiftTimes(date, start, end) : ['', ''];
  const same = ok ? p.data.shifts.filter((s) => s.personId === who.id && cross(s, a, b)) : [];
  const off = ok ? p.data.away.find((x) => x.personId === who.id && cross(x, a, b)) : undefined;
  if (who && !services.length) return <div className="note">Сотрудник не состоит в службе. Добавьте его в службу в разделе «Сотрудники».</div>;
  return <>
    {services.length > 1 && <label>Служба<select value={service} onChange={(e) => setSvc(e.target.value)}>{services.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>}
    <label>{repeat === 'once' ? 'День' : 'Первый день'}<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
    <div className="two">
      <label>С<input type="time" value={start} onChange={(e) => p.onTimes({ start: e.target.value, end })} /></label>
      <label>До<input type="time" value={end} onChange={(e) => p.onTimes({ start, end: e.target.value })} /></label>
    </div>
    <label>Повторять<select value={repeat} onChange={(e) => pick(e.target.value as Repeat)}>{(Object.keys(REPEAT) as Repeat[]).map((k) => <option key={k} value={k}>{REPEAT[k].title}</option>)}</select></label>
    {ok && end <= start && <div className="dim">Смена закончится на следующий день.</div>}
    {ok && repeat !== 'once' && <PlanForm key={`${who.id}:${date}`} services={p.data.services} service={service} personId={who.id} date={date} repeat={repeat} times={p.times} onDone={p.onShift} />}
    {repeat === 'once' && <>
    {off && <div className="note">В это время у сотрудника отмечено: {KIND[off.kind].toLowerCase()} по {dm(lastDay(off.endsAt))}. Дежурным он считаться не будет.</div>}
    {same.length > 0 && <div className="note">Уже стоит смена {same.map((s) => `${hm(s.startsAt)}–${hm(s.endsAt)}, ${s.serviceTitle}`).join('; ')}. Общее время посчитается один раз.</div>}
    {r.error && <p className="t-late" role="alert">{r.error}</p>}
    <button className="btn main" disabled={!ok || r.busy} onClick={() => void r.run(() => admin.addShift(service, who!.id, a, b), () => p.onShift('Смена поставлена'))}>Поставить смену</button>
    </>}
  </>;
}

function AwayForm({ p, who, day }: { p: Props; who: Person | undefined; day: number }) {
  const [kind, setKind] = useState<AbsenceKind>('sick');
  const [from, setFrom] = useState(() => ymd(day));
  const [to, setTo] = useState(() => ymd(day));
  const [note, setNote] = useState('');
  const r = useRun();
  const bad = !!from && !!to && to < from;
  const ok = !!who && !!from && !!to && !bad;
  const [startsAt, endsAt] = ok ? [new Date(midnight(from)).toISOString(), new Date(dayAfter(to)).toISOString()] : ['', ''];
  // Уже отмечен на эти дни или до самого их начала: скорее всего, нужно продлить, а не завести вторую запись.
  const near = ok ? p.data.away.find((x) => x.personId === who.id && Date.parse(x.startsAt) < Date.parse(endsAt) && Date.parse(x.endsAt) >= Date.parse(startsAt)) : undefined;
  const add = () => r.run(() => staff.addAbsence({ personId: who!.id, kind, startsAt, endsAt, ...(note.trim() && { note: note.trim() }) }), () => p.onAway({ personId: who!.id, kind, startsAt, endsAt }));
  return <>
    <label>Причина<select value={kind} onChange={(e) => setKind(e.target.value as AbsenceKind)}>{(Object.keys(KIND) as AbsenceKind[]).map((k) => <option key={k} value={k}>{KIND[k]}</option>)}</select></label>
    <div className="two">
      <label>С<input type="date" value={from} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value); }} /></label>
      <label>По (включительно)<input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
    </div>
    <label>Пояснение<input value={note} maxLength={200} placeholder="без диагнозов и личного" onChange={(e) => setNote(e.target.value)} /></label>
    {bad && <p className="t-late">«По» раньше, чем «С».</p>}
    {near && <div className="note">Уже отмечено: {KIND[near.kind].toLowerCase()}, {dm(near.startsAt)} — {dm(lastDay(near.endsAt))}. <button className="lnk" onClick={() => p.onOpen(near)}>Открыть и продлить</button></div>}
    {r.error && <p className="t-late" role="alert">{r.error}</p>}
    <button className="btn main" disabled={!ok || r.busy} onClick={() => void add()}>Отметить</button>
    <p className="dim small">Пока сотрудник отсутствует, программа не отдаёт ему заявки сама и не считает его на смене. Заявки, которые уже за ним, нужно раздать другим.</p>
  </>;
}

/** Поставить смену или отметить отсутствие. */
export function AddForm(p: Props) {
  const [id, setId] = useState(p.first.personId);
  const [away, setAway] = useState(p.first.away);
  const list = p.data.people.filter((x) => x.active && managed(p.can, x)).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  const who = list.find((x) => x.id === id);
  return <>
    <h2>{who?.name ?? 'Новая запись'}</h2>
    <div className="tabs" role="tablist">
      <button role="tab" aria-selected={!away} className={away ? '' : 'on'} onClick={() => setAway(false)}>Смена</button>
      <button role="tab" aria-selected={away} className={away ? 'on' : ''} onClick={() => setAway(true)}>Отсутствие</button>
    </div>
    <div className="form">
      <label>Кто<select value={who ? id : ''} onChange={(e) => setId(e.target.value)}><option value="">— выберите —</option>{list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      {away ? <AwayForm p={p} who={who} day={p.first.day} /> : <ShiftForm p={p} who={who} day={p.first.day} />}
    </div>
  </>;
}
