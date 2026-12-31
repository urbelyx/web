import { useState } from 'react';
import { admin } from '../../api/admin';
import type { Person } from '../../api/types';
import type { Can } from '../../app/rights';
import { useRun } from '../tasks/actions/useRun';
import { isPrivileged, mayAppoint } from './access';
import { Employer } from './Employer';
import type { PeopleData } from './PeopleScreen';
import { Reason } from './Reason';
import { POSITION, ROLE, ROLES, type PositionKey } from './roles';

type M = Person['memberships'][number];
interface Props { person: Person | null; d: PeopleData; can: Can; onSaved: (text: string, id?: string) => void }

function Memberships({ list, d, set }: { list: M[]; d: PeopleData; set: (m: M[]) => void }) {
  const free = d.services.filter((s) => !list.some((m) => m.serviceId === s.id));
  return (
    <div className="ms">
      {list.map((m, i) => (
        <div className="mrow" key={m.serviceId}>
          <span>{d.services.find((s) => s.id === m.serviceId)?.title ?? '—'}</span>
          <select aria-label="Должность" value={m.position} onChange={(e) => set(list.map((x, j) => (j === i ? { ...x, position: e.target.value as PositionKey } : x)))}>
            {Object.entries(POSITION).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <button className="lnk" onClick={() => set(list.filter((_, j) => j !== i))}>Убрать</button>
        </div>
      ))}
      {free.length > 0 && (
        <select aria-label="Добавить службу" value="" onChange={(e) => e.target.value && set([...list, { serviceId: e.target.value, position: 'worker' }])}>
          <option value="">+ Добавить службу</option>
          {free.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select>
      )}
    </div>
  );
}

const shiftsAhead = (e: unknown) => !!e && typeof e === 'object' && 'code' in e && e.code === 'shifts_ahead';
const roleSet = (x: string[]) => [...x].sort().join();
const placeSet = (x: M[]) => x.map((m) => `${m.serviceId}:${m.position}`).sort().join();

// Роли и службы только для чтения: менять их вправе ответственный за сотрудников, и не самому себе.
function Fixed({ p, d, self }: { p: Person; d: PeopleData; self: boolean }) {
  return (
    <>
      <div><b>Роль:</b> {p.roles.map((x) => ROLE[x] ?? x).join(', ') || '—'}</div>
      <div><b>Службы:</b> {p.memberships.map((m) => `${d.services.find((s) => s.id === m.serviceId)?.title ?? 'другая служба'}, ${POSITION[m.position] ?? m.position}`).join('; ') || '—'}</div>
      <div className="dim">{self ? 'Свои роли и службы менять нельзя.' : 'Роли и службы меняет ответственный за сотрудников.'}</div>
    </>
  );
}

/** Карточка: имя и телефон — любому, кто ведёт сотрудника; роли и службы — тому, кто оформляет, с основанием. */
export function Form({ person: p, d, can, onSaved }: Props) {
  const [name, setName] = useState(p?.name ?? '');
  const [phone, setPhone] = useState(p?.phone ?? '');
  const [roles, setRoles] = useState<string[]>(p?.roles ?? ['worker']);
  const [ms, setMs] = useState<M[]>(p?.memberships ?? []);
  const [employer, setEmployer] = useState(p?.employer?.id ?? '');
  const [reason, setReason] = useState('');
  const [ahead, setAhead] = useState(false);
  const r = useRun();
  const appoint = p ? mayAppoint(can, p) : true;
  const moved = !!p && appoint && (roleSet(roles) !== roleSet(p.roles) || placeSet(ms) !== placeSet(p.memberships));
  const flip = (k: string) => setRoles(roles.includes(k) ? roles.filter((x) => x !== k) : [...roles, k]);
  const hired = employer !== (p?.employer?.id ?? '') ? { employerId: employer || null } : {};
  const why = reason.trim() ? { reason: reason.trim() } : {};
  const move = (x: M[]) => { setMs(x); setAhead(false); r.clear(); };
  const save = (removeShifts = false) => r.run(async () => {
    const tel = phone.trim();
    if (p) await admin.updatePerson(p.id, { name: name.trim(), phone: tel || null, ...hired, ...(moved ? { roles, memberships: ms, ...why, ...(removeShifts ? { removeShifts } : {}) } : {}) })
      .catch((e: unknown) => { setAhead(shiftsAhead(e)); throw e; });
    else onSaved('Сотрудник добавлен', (await admin.createPerson({ name: name.trim(), roles, memberships: ms, ...(tel ? { phone: tel } : {}), ...hired, ...why })).id);
  }, () => p && onSaved('Сохранено'));
  return (
    <div className="form">
      <label>Фамилия, имя, отчество<input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} /></label>
      <label>Рабочий телефон<input value={phone} maxLength={32} inputMode="tel" onChange={(e) => setPhone(e.target.value)} /></label>
      {can('people.appoint') ? <Employer now={p?.employer} value={employer} set={setEmployer} />
        : p?.employer && <div><b>Где оформлен:</b> {p.employer.title}</div>}
      {!appoint && p ? <Fixed p={p} d={d} self={can.self(p.id)} /> : <>
        <b>Роль</b>
        <div className="chks">{ROLES.filter((k) => !isPrivileged(k) || can('people.privileged')).map((k) => (
          <label key={k}><input type="checkbox" checked={roles.includes(k)} onChange={() => flip(k)} /> {ROLE[k]}</label>))}</div>
        <b>Службы</b>
        <Memberships list={ms} d={d} set={move} />
        {(moved || !p) && <Reason value={reason} set={setReason} optional={!p} />}
      </>}
      {r.error && <div className="note" role="alert">{r.error}</div>}
      {ahead && <>
        <div className="dim">Отработанные смены останутся в календаре. Будущие пропадут, идущая закончится сейчас. Если на них нужен другой человек, поставьте его в календаре.</div>
        <button className="btn warn" disabled={!reason.trim() || r.busy} onClick={() => void save(true)}>Убрать смены и сохранить</button>
      </>}
      <button className="btn main" disabled={!name.trim() || !roles.length || (moved && !reason.trim()) || r.busy} onClick={() => void save()}>{p ? 'Сохранить' : 'Добавить'}</button>
    </div>
  );
}
