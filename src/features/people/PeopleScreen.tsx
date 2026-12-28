import { useMemo, useState } from 'react';
import { admin } from '../../api/admin';
import { errorText } from '../../api/errors';
import type { Person } from '../../api/types';
import type { Can } from '../../app/rights';
import { useLoad } from '../../app/useLoad';
import { Icon } from '../../ui/icons';
import { Toast, useToast } from '../../ui/Toast';
import { NoAcceptor, responsibleOf } from '../standins/NoAcceptor';
import { PersonCard } from './PersonCard';
import { PendingDevices } from './Devices';
import { RequiredRoles } from './RequiredRoles';
import { POSITION, ROLE } from './roles';

async function loadAll() {
  const [people, services] = await Promise.all([admin.people(), admin.services()]);
  return { people, services, responsible: await responsibleOf(services), at: Date.now() };
}
export type PeopleData = Awaited<ReturnType<typeof loadAll>>;

function Row({ p, d, on, onPick }: { p: Person; d: PeopleData; on: boolean; onPick: () => void }) {
  const where = p.memberships.map((m) => `${d.services.find((s) => s.id === m.serviceId)?.title ?? 'другая служба'}, ${POSITION[m.position] ?? m.position}`).join('; ');
  return (
    <tr className={`${on ? 'on' : ''} ${p.active ? '' : 'off'}`} onClick={onPick} tabIndex={-1}>
      <td><b>{p.name}</b>{p.availability === 'offline' && <span className="badge b-need"> не на связи</span>}{p.lockedUntil && Date.parse(p.lockedUntil) > d.at && <span className="badge b-need"> вход закрыт</span>}<small>{p.roles.map((r) => ROLE[r] ?? r).join(', ') || 'без роли'}</small></td>
      <td>{where || <span className="dim">без службы</span>}</td>
      <td style={{ width: 170 }}>{p.phone ?? <span className="dim">—</span>}</td>
      <td style={{ width: 150 }}>{!p.active ? <span className="badge">Отключён</span> : p.hasLogin ? <span className="badge b-ok">Может войти</span> : <span className="badge b-need">Нет входа</span>}</td>
    </tr>
  );
}

// «Сотрудники»: список, служба и должность, роль, телефон для связи, вход. Имя, телефон и вход ведёт people.manage, роли и службы — people.appoint.
export function PeopleScreen({ can }: { can: Can }) {
  const data = useLoad(loadAll);
  const toast = useToast();
  const [q, setQ] = useState('');
  const [svc, setSvc] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const d = data.data;
  const list = useMemo(() => (d?.people ?? [])
    .filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase().trim()) || (p.phone ?? '').replace(/\D/g, '').includes(q.replace(/\D/g, '') || '-'))
    .filter((p) => !svc || p.memberships.some((m) => m.serviceId === svc))
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'ru')), [d, q, svc]);
  const person = sel === 'new' ? null : list.find((p) => p.id === sel) ?? d?.people.find((p) => p.id === sel) ?? null;
  function saved(text: string, id?: string) { toast.say(text); if (id) setSel(id); void data.reload(); }
  return (
    <div className="body">
      <div className="top">
        <label className="search"><Icon name="search" /><input placeholder="Имя или телефон" aria-label="Найти сотрудника" value={q} onChange={(e) => setQ(e.target.value)} /></label>
        <select className="sel" aria-label="Служба" value={svc} onChange={(e) => setSvc(e.target.value)}>
          <option value="">Все службы</option>
          {d?.services.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select>
        <div className="r">{can('people.appoint') && <button className="btn main sm" onClick={() => setSel('new')}>Добавить сотрудника</button>}</div>
      </div>
      <div className="content">
        <div className="mainc">
          {data.error != null && <div className="err" role="alert"><span>{errorText(data.error)}</span><button className="btn sm" onClick={() => void data.reload()}>Повторить</button></div>}
          {d && <NoAcceptor rows={d.responsible} />}
          {can('people.manage') && <PendingDevices onDone={(t) => saved(t)} />}
          <div className="box">
            <h1 className="h">Сотрудники{d && <span className="dim"> · {list.length}</span>}</h1>
            <table>
              <thead><tr><th>Имя и роль</th><th>Служба и должность</th><th style={{ width: 170 }}>Телефон</th><th style={{ width: 150 }}>Вход</th></tr></thead>
              <tbody>
                {!d ? <tr><td colSpan={4}><div className="empty">Загрузка…</div></td></tr>
                  : list.length ? list.map((p) => <Row key={p.id} p={p} d={d} on={p.id === sel} onPick={() => setSel(p.id)} />)
                    : <tr><td colSpan={4}><div className="empty"><b>Никого не нашли</b></div></td></tr>}
              </tbody>
            </table>
          </div>
          {can('settings.manage') && <RequiredRoles />}
        </div>
        {d && sel && <PersonCard key={`${sel}:${person ? person.id : "new"}`} person={person} d={d} can={can} onClose={() => setSel(null)} onSaved={saved} />}
      </div>
      <Toast t={toast} onOpen={() => undefined} />
    </div>
  );
}
