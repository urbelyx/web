import { useState } from 'react';
import type { Person } from '../../api/types';
import type { Can } from '../../app/rights';
import { staffWork, type ReassignResult } from '../../api/staffWork';
import { useLoad } from '../../app/useLoad';
import { brand } from '../../ui/brand';
import { useRun } from '../tasks/actions/useRun';
import type { PeopleData } from './PeopleScreen';

type Saved = (text: string) => void;

// «Не на связи» (заболел, телефон сел): новые заявки ему сами не уходят. Вернётся — «Снова на связи».
function Availability({ p, onSaved }: { p: Person; onSaved: Saved }) {
  const r = useRun();
  const off = p.availability === 'offline';
  return (
    <div className="sec">
      <p>{off ? <span className="badge b-need">Не на связи</span> : <span className="badge b-ok">На связи</span>}</p>
      <p className="dim small">{off ? 'Новые заявки ему сами не уходят. Те, что уже за ним, сами никому не перейдут: раздайте их в разделе «Заявки».' : 'Если сотрудник заболел или не отвечает, отметьте: новые заявки ему не будут уходить сами.'}</p>
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      <button className="btn sm" disabled={r.busy} onClick={() => void r.run(() => staffWork.setAvailability(p.id, off ? 'available' : 'offline'), () => onSaved(off ? 'Снова на связи' : 'Отмечен: не на связи'))}>
        {off ? 'Снова на связи' : 'Отметить: не на связи'}
      </button>
    </div>
  );
}

function Specialties({ p, onSaved }: { p: Person; onSaved: Saved }) {
  const all = useLoad(staffWork.specialties);
  const [list, setList] = useState<string[]>(p.specialties ?? []);
  const r = useRun();
  const dirty = [...list].sort().join() !== [...(p.specialties ?? [])].sort().join();
  if (!all.data?.length) return null;
  const flip = (c: string) => setList(list.includes(c) ? list.filter((x) => x !== c) : [...list, c]);
  return (
    <div className="sec">
      <div className="chks">{all.data.map((s) => <label key={s.code}><input type="checkbox" checked={list.includes(s.code)} onChange={() => flip(s.code)} /> {s.title}</label>)}</div>
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      {dirty && <button className="btn sm main" disabled={r.busy} onClick={() => void r.run(() => staffWork.setSpecialties(p.id, list), () => onSaved('Специальности сохранены'))}>Сохранить специальности</button>}
    </div>
  );
}

function resultText(x: ReassignResult): string {
  const moved = x.moved.length ? `Передано: ${x.moved.map((m) => `№${m.number}`).join(', ')}.` : 'Передавать было нечего.';
  const skipped = x.skipped.length ? ` Не передано ${x.skipped.length}: ${x.skipped.map((s) => `${s.number ? `№${s.number} ` : ''}${s.reason}`).join('; ')}.` : '';
  return moved + skipped;
}

// Уходит в отпуск или уволился: все его заявки (отданные и начатые) — другому сотруднику.
function Reassign({ p, d, can, onSaved }: { p: Person; d: PeopleData; can: Can; onSaved: Saved }) {
  const mine = new Set(p.memberships.map((m) => m.serviceId).filter((id) => can.in('tasks.assign', id)));
  const others = d.people.filter((x) => x.id !== p.id && x.active && x.memberships.some((m) => mine.has(m.serviceId)));
  const [to, setTo] = useState('');
  const [sure, setSure] = useState(false);
  const [res, setRes] = useState('');
  const r = useRun();
  if (!others.length) return <p className="dim small">В его службах больше никого нет.</p>;
  const name = others.find((x) => x.id === to)?.name ?? '';
  const go = () => r.run(async (key) => { setRes(resultText(await staffWork.reassign(p.id, to, key))); }, () => { setSure(false); onSaved('Готово, итог в карточке'); });
  return (
    <div className="sec">
      <select className="sel" aria-label="Кому передать заявки" value={to} onChange={(e) => { setTo(e.target.value); setSure(false); setRes(''); }}>
        <option value="">Кому передать…</option>
        {others.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </select>
      {to && !sure && <button className="btn sm" onClick={() => setSure(true)}>Передать все его заявки</button>}
      {sure && <div className="row2"><span>Все заявки, отданные {p.name} и начатые им, перейдут к {name}. Ему придёт уведомление.</span>
        <button className="btn sm main" disabled={r.busy} onClick={() => void go()}>Да, передать</button>
        <button className="btn sm" onClick={() => setSure(false)}>Нет</button></div>}
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      {res && <p className="okmsg" role="status">{res}</p>}
    </div>
  );
}

function PushTest({ p }: { p: Person }) {
  const [res, setRes] = useState('');
  const r = useRun();
  const go = () => r.run(async () => {
    const n = await staffWork.pushTest(p.id);
    setRes(n ? `Отправили «Проверка связи» на ${n === 1 ? 'его телефон' : `${n} телефона`}. Спросите, пришло ли.` : 'Уведомления не на что отправить: приложение на телефоне ещё не входило.');
  }, () => undefined);
  return (
    <div className="sec">
      <button className="btn sm" disabled={r.busy} onClick={() => void go()}>Проверить уведомления на телефоне</button>
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      {res && <p className="dim small" role="status">{res}</p>}
    </div>
  );
}

// MAX сотрудника: связан ли, проверочное сообщение ему в MAX, отвязать.
function MaxBox({ p, onSaved }: { p: Person; onSaved: Saved }) {
  const data = useLoad(() => staffWork.messengers(p.id));
  const r = useRun();
  const [res, setRes] = useState('');
  const max = data.data?.find((x) => x.channel === 'max');
  if (!data.data) return null;
  if (!max) return <p className="dim small">MAX не связан. Сотрудник связывает его сам в приложении «{brand}», в профиле.</p>;
  const day = (iso: string) => new Date(iso).toLocaleDateString('ru-RU');
  return (
    <div className="sec">
      <p>MAX связан с {day(max.linkedAt)}{max.lastTestAt ? `, проверяли ${day(max.lastTestAt)}` : ''}.</p>
      <button className="btn sm" disabled={r.busy} onClick={() => void r.run(() => staffWork.testMax(p.id), () => setRes('Отправили сотруднику в MAX «Проверка связи». Спросите, пришло ли.'))}>Проверить MAX</button>
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      {res && <p className="dim small" role="status">{res}</p>}
      <UnlinkMax p={p} onSaved={(t) => { onSaved(t); void data.reload(); }} />
    </div>
  );
}

function UnlinkMax({ p, onSaved }: { p: Person; onSaved: Saved }) {
  const [sure, setSure] = useState(false);
  const r = useRun();
  if (!sure) return <button className="btn sm" onClick={() => setSure(true)}>Отвязать MAX</button>;
  return (
    <div className="row2"><span>Сотрудник больше не сможет входить через MAX, пока не свяжет его заново в приложении.</span>
      {r.error && <small className="t-late" role="alert">{r.error}</small>}
      <button className="btn sm warn" disabled={r.busy} onClick={() => void r.run(() => staffWork.unlinkMax(p.id), () => { setSure(false); onSaved('MAX отвязан'); })}>Да, отвязать</button>
      <button className="btn sm" onClick={() => setSure(false)}>Нет</button>
    </div>
  );
}

// Работа сотрудника в карточке: на связи ли, что умеет, кому отдать его заявки, доходят ли уведомления.
// У каждой части своё право: «на связи» — смены (duty.manage), заявки — назначение (tasks.assign), остальное — сотрудники (people.manage).
export function Work({ p, d, can, onSaved }: { p: Person; d: PeopleData; can: Can; onSaved: Saved }) {
  const manage = can.person('people.manage', p);
  const reassign = p.memberships.some((m) => can.in('tasks.assign', m.serviceId));
  return <>
    {can.person('duty.manage', p) && <><h3 className="sh">На связи</h3>
      <Availability p={p} onSaved={onSaved} /></>}
    {manage && <><h3 className="sh">Специальности</h3>
      <Specialties key={(p.specialties ?? []).join()} p={p} onSaved={onSaved} /></>}
    {reassign && <><h3 className="sh">Передать его заявки</h3>
      <Reassign p={p} d={d} can={can} onSaved={onSaved} /></>}
    {manage && p.hasLogin && <>
      <h3 className="sh">Уведомления и MAX</h3>
      <PushTest p={p} />
      <MaxBox p={p} onSaved={onSaved} />
    </>}
  </>;
}
