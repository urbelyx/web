import { useState } from 'react';
import { admin } from '../../api/admin';
import type { Person } from '../../api/types';
import type { Can } from '../../app/rights';
import { useRun } from '../tasks/actions/useRun';
import { secondFactor } from '../../api/secondFactor';
import { sessions } from '../../api/sessions';
import { LoginList, SessionList } from '../sessions/Sessions';
import { PersonDevices } from './Devices';
import { Login } from './Login';
import { Work } from './Work';
import { LoginCode } from './LoginCode';
import { Unlock } from './Unlock';
import type { PeopleData } from './PeopleScreen';
import { POSITION, ROLE, ROLES, type PositionKey } from './roles';

type M = Person['memberships'][number];
interface Props { person: Person | null; d: PeopleData; can: Can; onClose: () => void; onSaved: (text: string, id?: string) => void }

function Memberships({ list, d, can, set }: { list: M[]; d: PeopleData; can: Can; set: (m: M[]) => void }) {
  const free = d.services.filter((s) => can.in('people.manage', s.id) && !list.some((m) => m.serviceId === s.id));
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

function Form({ person: p, d, can, onSaved }: { person: Person | null; d: PeopleData; can: Can; onSaved: Props['onSaved'] }) {
  const [name, setName] = useState(p?.name ?? '');
  const [phone, setPhone] = useState(p?.phone ?? '');
  const [roles, setRoles] = useState<string[]>(p?.roles ?? ['worker']);
  const [ms, setMs] = useState<M[]>(() => {
    // Начальник одной службы добавляет людей только в неё: сразу подставляем.
    const own = can.org('people.manage') ? [] : d.services.filter((s) => can.in('people.manage', s.id));
    return p?.memberships ?? (own.length === 1 ? [{ serviceId: own[0]!.id, position: 'worker' }] : []);
  });
  // Без службы нового сотрудника заводит только тот, у кого право на всю организацию.
  const noService = !p && !ms.length && !can.org('people.manage');
  const r = useRun();
  const flip = (k: string) => setRoles(roles.includes(k) ? roles.filter((x) => x !== k) : [...roles, k]);
  const body = { name: name.trim(), roles, memberships: ms };
  const save = () => r.run(async () => {
    if (p) await admin.updatePerson(p.id, { ...body, phone: phone.trim() || null });
    else onSaved('Сотрудник добавлен', (await admin.createPerson({ ...body, ...(phone.trim() ? { phone: phone.trim() } : {}) })).id);
  }, () => p && onSaved('Сохранено'));
  return (
    <div className="form">
      <label>Фамилия, имя, отчество<input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} /></label>
      <label>Рабочий телефон<input value={phone} maxLength={32} inputMode="tel" onChange={(e) => setPhone(e.target.value)} /></label>
      <b>Роль</b>
      <div className="chks">{ROLES.map((k) => <label key={k}><input type="checkbox" checked={roles.includes(k)} onChange={() => flip(k)} /> {ROLE[k]}</label>)}</div>
      <b>Службы</b>
      <Memberships list={ms} d={d} can={can} set={setMs} />
      {noService && <div className="dim">Выберите службу: сотрудника без службы добавляет директор или администратор.</div>}
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <button className="btn main" disabled={!name.trim() || !roles.length || noService || r.busy} onClick={() => void save()}>{p ? 'Сохранить' : 'Добавить'}</button>
    </div>
  );
}

// Потерял телефон с приложением-аутентификатором: сброс, при следующем входе подключит заново.
function ResetSecondFactor({ p, onSaved }: { p: Person; onSaved: Props['onSaved'] }) {
  const [sure, setSure] = useState(false);
  const r = useRun();
  if (!sure) return <button className="btn sm" onClick={() => setSure(true)}>Сбросить код с телефона</button>;
  return (
    <div className="row2">
      <span>Сотрудник войдёт по паролю и настроит код заново. Делайте, только если он сам попросил: потерял или сменил телефон.</span>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <button className="btn sm warn" disabled={r.busy} onClick={() => void r.run(() => secondFactor.reset(p.id), () => { setSure(false); onSaved('Код с телефона сброшен'); })}>Да, сбросить</button>
      <button className="btn sm" onClick={() => setSure(false)}>Нет</button>
    </div>
  );
}

function Active({ p, onSaved }: { p: Person; onSaved: Props['onSaved'] }) {
  const r = useRun();
  return (
    <div className="sec">
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <button className={`btn sm ${p.active ? 'warn' : ''}`} disabled={r.busy}
        onClick={() => void r.run(() => admin.updatePerson(p.id, { active: !p.active }), () => onSaved(p.active ? 'Отключён: войти не сможет' : 'Снова работает'))}>
        {p.active ? 'Отключить' : 'Включить снова'}
      </button>
    </div>
  );
}

export function PersonCard({ person: p, d, can, onClose, onSaved }: Props) {
  const edit = p ? can.person('people.manage', p) : can('people.manage');
  return (
    <aside className="card open" aria-label="Карточка сотрудника">
      <button className="x" onClick={onClose} title="Закрыть">×</button>
      <div className="in">
        <h2>{p ? p.name : 'Новый сотрудник'}</h2>
        {edit && p && <Unlock key={p.lockedUntil ?? ''} p={p} now={d.at} onSaved={onSaved} />}
        {p && !edit && (
          <dl>
            <dt>Роль</dt><dd>{p.roles.map((x) => ROLE[x] ?? x).join(', ') || '—'}</dd>
            <dt>Телефон</dt><dd>{p.phone ?? '—'}</dd>
            {p.memberships.map((m) => <span key={m.serviceId}><dt>{d.services.find((s) => s.id === m.serviceId)?.title ?? 'Другая служба'}</dt><dd>{POSITION[m.position]}</dd></span>)}
          </dl>
        )}
        {p && !edit && can('people.manage') && <div className="note" role="status">Сотрудник работает ещё и в другой службе. Изменить его может директор или администратор.</div>}
        {edit && <Form person={p} d={d} can={can} onSaved={onSaved} />}
        {edit && p && p.active && p.roles.length === 1 && p.roles[0] === 'worker' && <>
          <h3 className="sh">Вход в приложение по коду</h3>
          <LoginCode key={p.id} p={p} />
        </>}
        {p && p.active && <Work p={p} d={d} can={can} onSaved={(t) => onSaved(t)} />}
        {edit && p && <Login p={p} onSaved={onSaved} />}
        {edit && p?.hasLogin && <>
          <h3 className="sh">Где сотрудник вошёл</h3>
          <SessionList showIp load={() => sessions.of(p.id)} end={(sid) => sessions.end(p.id, sid)} endAll={() => sessions.endAll(p.id)} />
          <h3 className="sh">Телефоны с приложением</h3>
          <PersonDevices personId={p.id} onSaved={(t) => onSaved(t)} />
          <h3 className="sh">Код с телефона при входе</h3>
          <ResetSecondFactor p={p} onSaved={onSaved} />
          <h3 className="sh">Попытки входа за 30 дней</h3>
          <LoginList personId={p.id} />
        </>}
      </div>
      {edit && p && <div className="foot"><Active p={p} onSaved={onSaved} /></div>}
    </aside>
  );
}
