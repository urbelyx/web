import { useState } from 'react';
import { standIns, type StandInKind } from '../../api/standIns';
import type { Person } from '../../api/types';
import { useRun } from '../tasks/actions/useRun';
import { Reason } from '../people/Reason';
import { period, ymd } from './dates';

interface Props { serviceId: string; people: Person[]; order: { personId: string; personName: string }[]; self: (id: string) => boolean; full: boolean; onDone: (text: string) => void }

const positionIn = (p: Person, serviceId: string) => p.memberships.find((m) => m.serviceId === serviceId)?.position;

/** Кого можно предложить: начальнику — только утверждённый список, себя — никому, приёмку — только мастеру. */
function choices({ serviceId, people, order, self, full }: Props, kind: StandInKind) {
  if (!full) return order.filter((o) => !self(o.personId)).map((o) => ({ id: o.personId, name: o.personName }));
  return people.filter((p) => p.active && !self(p.id) && (kind === 'acceptance' ? positionIn(p, serviceId) === 'master' : ['worker', 'master'].includes(positionIn(p, serviceId) ?? '')))
    .map((p) => ({ id: p.id, name: p.name }));
}

/** Назначить заместителя или поручить приёмку. Начальник назначает только на срок, ответственный — и бессрочно. */
export function Assign(props: Props) {
  const { serviceId, full, onDone } = props;
  const [today] = useState(() => Date.now());
  const [kind, setKind] = useState<StandInKind>('deputy');
  const [who, setWho] = useState('');
  const [from, setFrom] = useState(() => ymd(today));
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const r = useRun();
  const list = choices(props, kind);
  const bad = !!to && to < from;
  const add = () => r.run(() => standIns.create(serviceId, { personId: who, kind, reason: reason.trim(), ...period(from, to, today) }), () => onDone(kind === 'deputy' ? 'Заместитель назначен' : 'Приёмка поручена'));
  if (!full && !list.length) return <p className="dim">Список замещающих ещё не утверждён. Его составляет ответственный за сотрудников.</p>;
  return (
    <div className="form" role="group" aria-label="Назначить">
      {full && <div className="chips" role="radiogroup" aria-label="Что поручить">
        {([['deputy', 'Заместитель начальника'], ['acceptance', 'Приёмка работ мастеру']] as const).map(([k, t]) => (
          <button key={k} role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => { setKind(k); setWho(''); }}>{t}</button>))}
      </div>}
      <label>Кто<select value={who} onChange={(e) => setWho(e.target.value)}><option value="">Выберите</option>{list.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      {!list.length && <div className="dim">{kind === 'acceptance' ? 'В службе нет мастера.' : 'В службе больше никого нет.'}</div>}
      <div className="two">
        <label>С<input type="date" min={ymd(today)} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>По (включительно)<input type="date" min={from} value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      <div className="dim">{full ? 'Без даты окончания назначение бессрочное.' : 'Дата окончания обязательна. Бессрочно назначает ответственный за сотрудников.'}</div>
      <Reason value={reason} set={setReason} />
      {bad && <div className="note" role="alert">«По» раньше, чем «С».</div>}
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <button className="btn main" disabled={!who || !from || bad || (!full && !to) || !reason.trim() || r.busy} onClick={() => void add()}>Назначить</button>
    </div>
  );
}
