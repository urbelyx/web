import { useState } from 'react';
import { admin } from '../../api/admin';
import type { Specialty } from '../../api/staffWork';
import type { Service, WorkType } from '../../api/types';
import { useRun } from '../tasks/actions/useRun';
import { COMPLEXITY } from '../tasks/dispatch';

interface Who { specialties: string[]; universal: boolean }

// Кому подходит работа: одна из специальностей или любой исполнитель. Пусто — исполнителя выбирает человек.
function WhoCan({ v, all, onChange }: { v: Who; all: Specialty[]; onChange: (v: Who) => void }) {
  const [open, setOpen] = useState(false);
  const names = all.filter((s) => v.specialties.includes(s.code)).map((s) => s.title).join(', ');
  const flip = (c: string) => onChange({ ...v, specialties: v.specialties.includes(c) ? v.specialties.filter((x) => x !== c) : [...v.specialties, c] });
  const text = v.universal ? 'любой исполнитель' : names || <span className="gap">не указано, распределяет человек</span>;
  if (!open) return <><span>{text}</span> <button className="lnk" onClick={() => setOpen(true)}>Изменить</button></>;
  return (
    <div className="chks one">
      <label><input type="checkbox" checked={v.universal} onChange={(e) => onChange({ ...v, universal: e.target.checked })} /> Любой исполнитель службы</label>
      {!v.universal && all.map((s) => <label key={s.code}><input type="checkbox" checked={v.specialties.includes(s.code)} onChange={() => flip(s.code)} /> {s.title}</label>)}
    </div>
  );
}

const hours = (min: number) => String(Math.round((min / 60) * 10) / 10);

export function TypeRow({ w, services, specialties, onSaved }: { w: WorkType; services: Service[]; specialties: Specialty[]; onSaved: (t: string) => void }) {
  const [due, setDue] = useState(hours(w.dueMinutes));
  const [svc, setSvc] = useState(w.serviceId ?? '');
  const [over, setOver] = useState(w.overHouse);
  const [who, setWho] = useState<Who>({ specialties: w.specialties, universal: w.universal });
  const [cx, setCx] = useState(w.complexity);
  const r = useRun();
  const dueMin = Math.max(1, Math.round(Number(due) * 60));
  const whoDirty = who.universal !== w.universal || [...who.specialties].sort().join() !== [...w.specialties].sort().join();
  const dirty = dueMin !== w.dueMinutes || (svc || null) !== (w.serviceId ?? null) || (!!svc && over) !== w.overHouse || whoDirty || cx !== w.complexity;
  const save = () => r.run(() => admin.updateWorkType(w.id, { dueMinutes: dueMin, serviceId: svc || null, overHouse: !!svc && over, ...(whoDirty ? who : {}), ...(cx !== w.complexity ? { complexity: cx } : {}) }), () => onSaved(`Сохранено: ${w.title}`));
  return (
    <tr>
      <td><b>{w.title}</b>{w.notification ? <small>оповещение жителям, не заявка</small> : null}{r.error && <small className="t-late">{r.error}</small>}</td>
      <td style={{ width: 130, whiteSpace: 'nowrap' }}><input className="n" aria-label="Срок, часов" inputMode="decimal" value={due} onChange={(e) => setDue(e.target.value)} /> ч</td>
      <td><select aria-label="Служба" value={svc} onChange={(e) => setSvc(e.target.value)}><option value="">по дому (ЖЭУ участка)</option>{services.filter((s) => !s.isDefault).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select>
        {svc && <label className="chk"><input type="checkbox" checked={over} onChange={(e) => setOver(e.target.checked)} /> Важнее участка дома</label>}
        {svc && <small>{over ? 'Всегда в эту службу, даже если дом за ЖЭУ (например, запах газа).' : 'В эту службу, только если дом не закреплён за ЖЭУ.'}</small>}</td>
      <td className="wrap">{w.notification ? '—' : <WhoCan v={who} all={specialties} onChange={setWho} />}</td>
      <td style={{ width: 130 }}>{!w.notification && <select aria-label="Сложность" value={cx} onChange={(e) => setCx(Number(e.target.value))}>{[1, 2, 3].map((n) => <option key={n} value={n}>{COMPLEXITY[n]}</option>)}</select>}</td>
      <td style={{ width: 140 }}>{dirty && Number(due) > 0 && <button className="btn sm main" disabled={r.busy} onClick={() => void save()}>Сохранить</button>}</td>
    </tr>
  );
}
