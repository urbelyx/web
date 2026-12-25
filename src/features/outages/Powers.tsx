import { useState } from 'react';
import { admin } from '../../api/admin';
import { errorText } from '../../api/errors';
import { POWERS, powers, type Delegation, type Power } from '../../api/outages';
import { useLoad } from '../../app/useLoad';
import { useRun } from '../tasks/actions/useRun';
import { day, fromField } from './text';

const KINDS = Object.keys(POWERS) as Power[];
async function load() {
  const [list, people, services] = await Promise.all([powers.list(), admin.people(), admin.services()]);
  return { list: list.filter((d) => d.state !== 'ended'), people: people.filter((p) => p.active), services };
}
type Data = Awaited<ReturnType<typeof load>>;

function Give({ d, onDone }: { d: Data; onDone: (text: string) => void }) {
  const [who, setWho] = useState('');
  const [kinds, setKinds] = useState<Power[]>([]);
  const [where, setWhere] = useState('');
  const [to, setTo] = useState('');
  const [toDeputy, setToDeputy] = useState(false);
  const [reason, setReason] = useState('');
  const r = useRun();
  const inService = !!where && where !== 'org';
  const toggle = (k: Power) => setKinds((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]));
  // Каждое право — отдельная запись. Уже выданное снимается с выбора, чтобы повтор не споткнулся о него.
  const give = () => r.run(async () => {
    for (const kind of kinds) {
      await powers.give({ personId: who, kind, serviceId: where === 'org' ? null : where, reason: reason.trim(), toDeputy: inService && toDeputy, ...(to && { endsAt: fromField(to)! }) });
      setKinds((l) => l.filter((x) => x !== kind));
    }
  }, () => { setReason(''); setToDeputy(false); onDone('Полномочия назначены'); });
  return (
    <section className="pad" aria-label="Назначить полномочия">
      <div className="form inline">
        <label>Кому<select value={who} onChange={(e) => setWho(e.target.value)}><option value="">— выберите —</option>{d.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
        <label>Где<select value={where} onChange={(e) => setWhere(e.target.value)}><option value="">— выберите —</option>{d.services.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}<option value="org">Вся организация</option></select></label>
        <label>До (пусто — бессрочно)<input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <label style={{ flex: 1 }}>Основание<input value={reason} maxLength={200} placeholder="Приказ или распоряжение" onChange={(e) => setReason(e.target.value)} /></label>
      </div>
      <div className="row2 kinds">{KINDS.map((k) => <label className="chk" key={k}><input type="checkbox" checked={kinds.includes(k)} onChange={() => toggle(k)} />{POWERS[k]}</label>)}
        {inService && <label className="chk"><input type="checkbox" checked={toDeputy} onChange={(e) => setToDeputy(e.target.checked)} />Передавать заместителю, пока он замещает</label>}
        <button className="btn main sm" disabled={!who || !where || !kinds.length || !reason.trim() || r.busy} onClick={() => void give()}>Назначить</button></div>
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
    </section>
  );
}

function Stop({ d, onDone }: { d: Delegation; onDone: () => void }) {
  const [reason, setReason] = useState<string | null>(null);
  const r = useRun();
  if (reason === null) return <button className="lnk" onClick={() => setReason('')}>Прекратить</button>;
  return <span className="row2"><input value={reason} placeholder="Основание" aria-label="Основание прекращения" maxLength={200} onChange={(e) => setReason(e.target.value)} /><button className="lnk" disabled={!reason.trim() || r.busy} onClick={() => void r.run(async () => { await powers.stop(d.id, reason.trim()); }, onDone)}>Да</button><button className="lnk" onClick={() => setReason(null)}>Нет</button>{r.error && <small className="t-late">{r.error}</small>}</span>;
}

// Кто может вести отключения. Права назначаются человеку, а не роли; служба ограничивает его домами участка.
export function Powers({ onDone }: { onDone: (text: string) => void }) {
  const data = useLoad(load);
  const d = data.data;
  const done = (text: string) => { onDone(text); void data.reload(); };
  if (!d) return <div className="empty">{data.error ? errorText(data.error) : 'Загрузка…'}</div>;
  return (
    <>
      <p className="hint">Каждое право назначается отдельно и только на выбранную службу или на всю организацию.</p>
      <Give d={d} onDone={done} />
      <table>
        <thead><tr><th>Кто</th><th>Что может</th><th>Где</th><th style={{ width: 190 }}>До</th><th style={{ width: 260 }} /></tr></thead>
        <tbody>
          {d.list.map((x) => (
            <tr key={x.id}><td><b>{x.personName}</b><small title={x.reason}>{x.reason}</small></td><td>{POWERS[x.kind as Power]}</td>
              <td>{x.serviceId ? (d.services.find((s) => s.id === x.serviceId)?.title ?? 'служба') : 'Вся организация'}{x.toDeputy && <small>и заместителю</small>}</td>
              <td>{x.state === 'planned' ? `с ${day(x.startsAt)}` : (day(x.endsAt) ?? 'бессрочно')}</td><td><Stop d={x} onDone={() => done('Полномочие прекращено')} /></td></tr>
          ))}
          {!d.list.length && <tr><td colSpan={5}><div className="empty"><b>Пока никому не назначено</b>До назначения регистрировать отключения некому.</div></td></tr>}
        </tbody>
      </table>
    </>
  );
}
