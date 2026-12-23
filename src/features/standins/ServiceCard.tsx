import { useState } from 'react';
import { errorText } from '../../api/errors';
import { standIns, type StandIn } from '../../api/standIns';
import type { Person, Service } from '../../api/types';
import type { Can } from '../../app/rights';
import { useLoad } from '../../app/useLoad';
import { Reason } from '../people/Reason';
import { useRun } from '../tasks/actions/useRun';
import { Assign } from './Assign';
import { termText } from './dates';
import { Order } from './Order';

const KIND: Record<StandIn['kind'], string> = { deputy: 'заместитель', acceptance: 'приёмка работ' };
const STATE: Record<StandIn['state'], [string, string]> = { active: ['Действует', 'b-ok'], planned: ['Ещё не началось', 'b-asg'], ended: ['Закончилось', ''] };

function End({ s, onDone }: { s: StandIn; onDone: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const r = useRun();
  if (!open) return <button className="lnk" aria-label={`Прекратить: ${s.personName}`} onClick={() => setOpen(true)}>Прекратить…</button>;
  return (
    <div className="form">
      <Reason value={reason} set={setReason} />
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <span className="row2">
        <button className="btn sm warn" disabled={!reason.trim() || r.busy} onClick={() => void r.run(() => standIns.end(s.serviceId, s.id, reason.trim()), () => onDone('Назначение прекращено'))}>Прекратить</button>
        <button className="btn sm" onClick={() => setOpen(false)}>Назад</button>
      </span>
    </div>
  );
}

function Item({ s, end, onDone }: { s: StandIn; end: boolean; onDone: (text: string) => void }) {
  const [text, cls] = STATE[s.state];
  return (
    <li>
      <div><b>{s.personName}</b>, {KIND[s.kind]} <span className={`badge ${cls}`}>{s.endedAt ? 'Прекращено' : text}</span></div>
      <div className="dim">{termText(s)}. {s.reason}{s.endReason ? `. Прекращено: ${s.endReason}` : ''}</div>
      {end && s.state !== 'ended' && <End s={s} onDone={onDone} />}
    </li>
  );
}

async function load(id: string) {
  const [list, order] = await Promise.all([standIns.list(id), standIns.order(id)]);
  return { list, order };
}

interface Props { service: Service; people: Person[]; can: Can; onClose: () => void; onChanged: (text: string) => void }

/** Назначения одной службы. Охват «организация» — всё; начальник — временный заместитель из утверждённого списка. */
export function ServiceCard({ service: s, people, can, onClose, onChanged }: Props) {
  const data = useLoad(() => load(s.id));
  const [past, setPast] = useState(false);
  const full = can.org('standins.manage');
  const edit = full || can.in('standins.manage', s.id);
  const done = (text: string) => { onChanged(text); void data.reload(); };
  const d = data.data;
  const now = d?.list.filter((x) => x.state !== 'ended') ?? [];
  const old = d?.list.filter((x) => x.state === 'ended') ?? [];
  const mayEnd = (x: StandIn) => full || (edit && x.kind === 'deputy' && !!x.endsAt);
  const common = { serviceId: s.id, people, self: can.self, onDone: done };
  return (
    <aside className="card open" aria-label="Замещения службы">
      <button className="x" onClick={onClose} title="Закрыть">×</button>
      <div className="in">
        <h2>{s.title}</h2>
        {data.error != null && <div className="note" role="alert">{errorText(data.error)} <button className="lnk" onClick={() => void data.reload()}>Повторить</button></div>}
        {!d ? !data.error && <p className="dim">Загружается…</p> : <>
          <h3 className="sh">Назначены</h3>
          {now.length ? <ul className="given">{now.map((x) => <Item key={x.id} s={x} end={mayEnd(x)} onDone={done} />)}</ul> : <p className="dim">Никто не назначен.</p>}
          <h3 className="sh">Кто заменит при внезапном отсутствии</h3>
          <Order key={d.order.map((x) => x.personId).join()} {...common} order={d.order} edit={full} />
          {edit && <><h3 className="sh">Назначить</h3><Assign key={d.list.length} {...common} order={d.order} full={full} /></>}
          {old.length > 0 && <><button className="lnk" onClick={() => setPast(!past)}>{past ? 'Скрыть законченные' : `Законченные: ${old.length}`}</button>
            {past && <ul className="given">{old.map((x) => <Item key={x.id} s={x} end={false} onDone={done} />)}</ul>}</>}
        </>}
      </div>
    </aside>
  );
}
