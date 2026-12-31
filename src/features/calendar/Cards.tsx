import { useState } from 'react';
import { admin } from '../../api/admin';
import { kindWord, staff, type Absence } from '../../api/staff';
import { plural } from '../tasks/format';
import { useRun } from '../tasks/actions/useRun';
import { dayAfter, dayTitle, dm, hm, lastDay, ymd } from './days';
import { orGone } from './load';
import { RemoveAhead } from './Plan';
import { gapEnd, hours, type Shift } from './rows';

function Remove({ what, run, onDone }: { what: string; run: () => Promise<void>; onDone: () => void }) {
  const [sure, setSure] = useState(false);
  const r = useRun();
  if (!sure) return <button className="btn sm warn" onClick={() => setSure(true)}>{what}</button>;
  return <span className="row2">{r.error && <small className="t-late" role="alert">{r.error}</small>}
    <button className="btn sm warn" disabled={r.busy} onClick={() => void r.run(run, onDone)}>Да, убрать</button><button className="btn sm" onClick={() => setSure(false)}>Нет</button></span>;
}

const long = (s: Shift) => hours((Date.parse(s.endsAt) - Date.parse(s.startsAt)) / 60_000);

/** Смены одного дня. */
export function ShiftCard({ shifts, day, name, gone, away, may, now, onAdd, onRemoved }: { shifts: Shift[]; day: number; name: string; gone: boolean; away: Absence[]; may: (serviceId: string) => boolean; now: number; onAdd: ((away: boolean) => void) | null; onRemoved: (text: string) => void }) {
  return <>
    <h2>{name}</h2>
    <p className="dim day">{dayTitle(day)}</p>
    {shifts.map((s) => (
      <section key={s.id} className="one">
        <b>{hm(s.startsAt)}–{hm(s.endsAt)}</b> <span className="dim">{long(s)} ч · {s.serviceTitle}</span>
        <div className="dim">{ymd(Date.parse(s.startsAt)) === ymd(Date.parse(s.endsAt)) ? dm(s.startsAt) : `с ${dm(s.startsAt)} до ${dm(s.endsAt)}`}</div>
        {gone && Date.parse(s.endsAt) > now ? <div className="note">Нужна замена: сотрудник отключён. Поставьте смену другому, а эту уберите.</div>
          : gapEnd(s, away) > now && <div className="note">Нужна замена: сотрудник в это время отсутствует. Поставьте смену другому, а эту уберите.</div>}
        {may(s.serviceId) && <Remove what="Убрать смену" run={() => orGone(admin.removeShift(s.serviceId, s.id))} onDone={() => onRemoved('Смена убрана')} />}
        {may(s.serviceId) && <RemoveAhead s={s} now={now} onDone={onRemoved} />}
      </section>
    ))}
    {onAdd && <div className="row2"><button className="btn sm" onClick={() => onAdd(true)}>Отметить отсутствие</button><button className="btn sm" onClick={() => onAdd(false)}>Ещё смена</button></div>}
  </>;
}

/** Продлить или закончить раньше: одно поле, что случится — на кнопке. */
function End({ a, onMoved, onStale }: { a: Absence; onMoved: (endsAt: string) => void; onStale: () => void }) {
  const last = ymd(lastDay(a.endsAt));
  const [to, setTo] = useState(last);
  const r = useRun(onStale);
  const early = !!to && to < ymd(Date.parse(a.startsAt));
  const ok = !!to && to !== last && !early;
  const save = () => { const endsAt = new Date(dayAfter(to)).toISOString(); return r.run(() => staff.moveAbsenceEnd(a.id, a.endsAt, endsAt), () => onMoved(endsAt)); };
  const until = to ? dm(`${to}T12:00`) : '';
  return (
    <div className="form">
      <label>Отсутствует по (включительно)<input type="date" value={to} min={ymd(Date.parse(a.startsAt))} onChange={(e) => setTo(e.target.value)} /></label>
      {early && <p className="t-late">Это раньше начала. Если отметили по ошибке, уберите запись.</p>}
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      <button className="btn main" disabled={!ok || r.busy} onClick={() => void save()}>{!ok ? 'Продлить' : to > last ? `Продлить по ${until}` : `Закончить раньше, ${until}`}</button>
    </div>
  );
}

interface AwayProps { a: Absence; shifts: Shift[]; edit: boolean; now: number; onMoved: (endsAt: string) => void; onStale: () => void; onRemoved: () => void; onGive: (() => void) | null }

/** Отпуск, больничный и другое: срок, продление, что с заявками и сменами. */
export function AwayCard({ a, shifts, edit, now, onMoved, onStale, onRemoved, onGive }: AwayProps) {
  const days = Math.round((Date.parse(a.endsAt) - Date.parse(a.startsAt)) / 86_400_000) || 1;
  const ahead = shifts.filter((s) => Date.parse(s.endsAt) > now);
  const on = Date.parse(a.startsAt) <= now && Date.parse(a.endsAt) > now;
  return <>
    <h2>{a.personName}</h2>
    <p className="day"><b>{kindWord(a.kind)}</b>{on && <span className="duty">сейчас</span>}<br />{dm(a.startsAt)} — {dm(lastDay(a.endsAt))} <span className="dim">· {days} {plural(days, 'день', 'дня', 'дней')}</span></p>
    {a.note && <p>{a.note}</p>}
    {ahead.length > 0 && <div className="note">На эти дни стоят смены: {ahead.map((s) => `${dm(s.startsAt)} ${hm(s.startsAt)}–${hm(s.endsAt)}`).join('; ')}. Поставьте их другим, а здесь уберите.</div>}
    {edit && <End key={a.endsAt} a={a} onMoved={onMoved} onStale={onStale} />}
    <div className="row2">
      {on && onGive && <button className="btn sm" onClick={onGive}>Раздать заявки</button>}
      {edit && <Remove what="Убрать отметку" run={() => orGone(staff.removeAbsence(a.id))} onDone={onRemoved} />}
    </div>
  </>;
}
