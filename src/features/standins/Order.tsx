import { useState } from 'react';
import { standIns } from '../../api/standIns';
import type { Person } from '../../api/types';
import { Reason } from '../people/Reason';
import { useRun } from '../tasks/actions/useRun';

type Item = { personId: string; personName: string };
interface Props { serviceId: string; order: Item[]; people: Person[]; self: (id: string) => boolean; edit: boolean; onDone: (text: string) => void }

const move = (list: Item[], i: number, by: number) => {
  const out = [...list];
  const [x] = out.splice(i, 1);
  out.splice(i + by, 0, x!);
  return out;
};

/** Порядок замещения: если начальник внезапно недоступен, программа сама ставит первого доступного из списка. */
export function Order({ serviceId, order, people, self, edit, onDone }: Props) {
  const [list, setList] = useState(order);
  const [reason, setReason] = useState('');
  const r = useRun();
  const changed = list.map((x) => x.personId).join() !== order.map((x) => x.personId).join();
  const free = people.filter((p) => p.active && !self(p.id) && !list.some((x) => x.personId === p.id)
    && p.memberships.some((m) => m.serviceId === serviceId && m.position !== 'chief'));
  return (
    <>
      {!list.length && <p className="dim">Список пуст. При внезапном отсутствии начальника его никто не заменит.</p>}
      <ol className="order">
        {list.map((x, i) => (
          <li key={x.personId}><span>{x.personName}</span>{edit && <span className="ops">
            <button className="lnk" disabled={!i} aria-label={`${x.personName}: выше`} onClick={() => setList(move(list, i, -1))}>Выше</button>
            <button className="lnk" aria-label={`${x.personName}: убрать`} onClick={() => setList(list.filter((_, j) => j !== i))}>Убрать</button></span>}</li>
        ))}
      </ol>
      {edit && free.length > 0 && <select className="sel" aria-label="Добавить в список" value="" onChange={(e) => { const p = free.find((x) => x.id === e.target.value); if (p) setList([...list, { personId: p.id, personName: p.name }]); }}>
        <option value="">+ Добавить в список</option>{free.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>}
      {changed && <div className="form">
        <Reason value={reason} set={setReason} />
        {r.error && <div className="note" role="alert">{r.error}</div>}
        <span className="row2">
          <button className="btn sm main" disabled={!reason.trim() || r.busy} onClick={() => void r.run(() => standIns.setOrder(serviceId, list.map((x) => x.personId), reason.trim()), () => onDone('Порядок замещения утверждён'))}>Утвердить список</button>
          <button className="btn sm" onClick={() => { setList(order); setReason(''); }}>Отмена</button>
        </span>
      </div>}
    </>
  );
}
