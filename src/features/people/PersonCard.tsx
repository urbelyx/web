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
import { mayAppoint, mayManage } from './access';
import { Form } from './Form';
import type { PeopleData } from './PeopleScreen';
import { Reason } from './Reason';
import { POSITION, ROLE } from './roles';

interface Props { person: Person | null; d: PeopleData; can: Can; onClose: () => void; onSaved: (text: string, id?: string) => void }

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

// Отключение и возврат — кадровое решение: ядро требует основание и пишет его в журнал.
function Active({ p, onSaved }: { p: Person; onSaved: Props['onSaved'] }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const r = useRun();
  const name = p.active ? 'Отключить' : 'Включить снова';
  if (!open) return <div className="sec"><button className={`btn sm ${p.active ? 'warn' : ''}`} onClick={() => setOpen(true)}>{name}…</button></div>;
  return (
    <div className="form">
      <Reason value={reason} set={setReason} />
      {p.active && <div className="dim">Войти сотрудник не сможет. Его заявки сами никому не перейдут, передайте их заранее. О непереданных диспетчер получит сигнал. Отчёты, которые ещё не ушли с его телефона, придут, только если включить его снова и он войдёт: пусть сначала всё отправит.</div>}
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <span className="row2">
        <button className={`btn sm ${p.active ? 'warn' : 'main'}`} disabled={!reason.trim() || r.busy}
          onClick={() => void r.run(() => admin.updatePerson(p.id, { active: !p.active, reason: reason.trim() }), () => onSaved(p.active ? 'Отключён: войти не сможет' : 'Снова работает'))}>{name}</button>
        <button className="btn sm" onClick={() => setOpen(false)}>Назад</button>
      </span>
    </div>
  );
}

/** Почему карточку нельзя править, если право на сотрудников у человека есть. */
function whyNot(p: Person, can: Can): string {
  return can.person('people.manage', p) ? 'У этого сотрудника права шире одной службы. Его карточку ведёт ответственный за сотрудников или администратор.'
    : 'Сотрудник работает ещё и в другой службе. Изменить его может ответственный за сотрудников или администратор.';
}

export function PersonCard({ person: p, d, can, onClose, onSaved }: Props) {
  const edit = p ? mayManage(can, p) : can('people.appoint');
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
            {p.employer && <><dt>Где оформлен</dt><dd>{p.employer.title}</dd></>}
            {p.memberships.map((m) => <span key={m.serviceId}><dt>{d.services.find((s) => s.id === m.serviceId)?.title ?? 'Другая служба'}</dt><dd>{POSITION[m.position]}</dd></span>)}
          </dl>
        )}
        {p && !edit && can('people.manage') && <div className="note" role="status">{whyNot(p, can)}</div>}
        {edit && <Form key={JSON.stringify([p?.roles, p?.memberships, p?.employer])} person={p} d={d} can={can} onSaved={onSaved} />}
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
      {p && mayAppoint(can, p) && <div className="foot"><Active key={String(p.active)} p={p} onSaved={onSaved} /></div>}
    </aside>
  );
}
