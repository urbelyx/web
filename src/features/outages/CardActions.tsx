import { useState } from 'react';
import { isStale, outages, type Outage } from '../../api/outages';
import { useRun } from '../tasks/actions/useRun';
import { Places, placesOf, type Picked } from './Places';
import { byHouse, fromField, partText, toField, toInput } from './text';

export interface FormProps { o: Outage; onDone: (o: Outage, text: string) => void; onStale: () => void; onBack: () => void }

/** Запрос по записи. Её уже изменили — карточка подгружает свежую. */
function useAct({ onDone, onStale }: Pick<FormProps, 'onDone' | 'onStale'>) {
  const r = useRun();
  const act = (fn: () => Promise<Outage>, text: (o: Outage) => string) => r.run(async () => {
    try { const o = await fn(); onDone(o, text(o)); } catch (e) { if (isStale(e)) onStale(); throw e; }
  }, () => undefined);
  return { busy: r.busy, error: r.error, act };
}
const Err = ({ text }: { text: string }) => (text ? <div className="note" role="alert">{text}</div> : null);

// Восстановление: всё сразу или по отмеченным местам. Подъезд внутри отключённого дома можно назвать отдельно.
export function Restore(p: FormProps) {
  const open = p.o.places.filter((x) => x.confirmed && !x.restoredAt);
  const [ids, setIds] = useState(() => new Set(open.map((x) => x.id)));
  const [inside, setInside] = useState<Picked[]>([]);
  const [at, setAt] = useState(() => toField(new Date().toISOString()));
  const [note, setNote] = useState('');
  const a = useAct(p);
  const all = ids.size === open.length && !inside.length && p.o.places.every((x) => x.confirmed);
  const toggle = (id: string) => setIds((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
  const whole = byHouse(open).filter((h) => h.places.some((x) => x.part === 'house' && !ids.has(x.id)));
  const go = () => {
    const places = all ? undefined : [...toInput(open.filter((x) => ids.has(x.id))), ...placesOf(inside.filter((x) => x.entrances.trim() || x.risers.trim()))];
    void a.act(() => outages.restore(p.o, { places, restoredAt: fromField(at) ?? undefined, note: note.trim() || undefined }), (o) => (o.state === 'finished' ? 'Восстановлено, отключение завершено' : 'Восстановление отмечено'));
  };
  const some = ids.size > 0 || inside.some((x) => x.entrances.trim() || x.risers.trim());
  return (
    <div className="foot scroll">
      <b>Где восстановили</b>
      <div className="opts">
        {open.map((x) => <label key={x.id}><input type="checkbox" checked={ids.has(x.id)} onChange={() => toggle(x.id)} /> {x.addressText}, {partText(x)}</label>)}
      </div>
      {whole.map((h) => {
        const mine = inside.find((x) => x.houseId === h.houseId) ?? { houseId: h.houseId, address: h.address, entrances: '', risers: '' };
        const set = (over: Partial<Picked>) => setInside([...inside.filter((x) => x.houseId !== h.houseId), { ...mine, ...over }]);
        return <div className="form two" key={h.houseId} role="group" aria-label={`Часть дома ${h.address}`}><label>{h.address}: подъезды<input value={mine.entrances} placeholder="например, 1, 2" onChange={(e) => set({ entrances: e.target.value })} /></label><label>Стояки<input value={mine.risers} onChange={(e) => set({ risers: e.target.value })} /></label></div>;
      })}
      <div className="form"><label>Когда<input type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} /></label><label>Пояснение<input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} /></label></div>
      <Err text={a.error} />
      <div className="row"><button className="btn main" disabled={!some || !at || a.busy} onClick={go}>{all ? 'Восстановлено везде' : 'Отметить'}</button><button className="btn" onClick={p.onBack}>Назад</button></div>
    </div>
  );
}

export function Terms(p: FormProps) {
  const [reason, setReason] = useState(p.o.reason);
  const [to, setTo] = useState(toField(p.o.plannedEndAt));
  const [from, setFrom] = useState(toField(p.o.actualStartAt));
  const [note, setNote] = useState('');
  const a = useAct(p);
  const changed = { ...(reason.trim() !== p.o.reason && { reason: reason.trim() }), ...(to !== toField(p.o.plannedEndAt) && { plannedEndAt: fromField(to) }), ...(from !== toField(p.o.actualStartAt) && { actualStartAt: fromField(from) }) };
  return (
    <div className="foot scroll">
      <b>Сроки и причина</b>
      <div className="form">
        <label>Срок восстановления<input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <label>Началось на самом деле<input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>Причина<input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} /></label>
        <label>Почему меняем<input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} /></label>
      </div>
      {!to && <div className="dim">Без срока жителю ответим, что он пока неизвестен.</div>}
      <Err text={a.error} />
      <div className="row"><button className="btn main" disabled={!Object.keys(changed).length || !reason.trim() || a.busy} onClick={() => void a.act(() => outages.terms(p.o, { ...changed, ...(note.trim() && { note: note.trim() }) }), () => 'Сроки изменены')}>Сохранить</button><button className="btn" onClick={p.onBack}>Назад</button></div>
    </div>
  );
}

export function Supplement({ add, ...p }: FormProps & { add: Picked[] }) {
  const [list, setList] = useState<Picked[]>(add);
  const a = useAct(p);
  return (
    <div className="foot scroll">
      <b>Дополнить домами, подъездами или стояками</b>
      <div className="form"><Places list={list} onChange={setList} /></div>
      {p.o.state === 'confirmed' && <div className="dim">Новые места начнут действовать после подтверждения.</div>}
      <Err text={a.error} />
      <div className="row"><button className="btn main" disabled={!list.length || a.busy} onClick={() => void a.act(() => outages.addPlaces(p.o, placesOf(list)), () => 'Места добавлены')}>Добавить</button><button className="btn" onClick={p.onBack}>Назад</button></div>
    </div>
  );
}

export function Cancel(p: FormProps) {
  const [reason, setReason] = useState('');
  const a = useAct(p);
  return (
    <div className="foot">
      <b>Отменить запись</b>
      <textarea rows={2} maxLength={500} placeholder="Почему отменяем" aria-label="Почему отменяем" value={reason} onChange={(e) => setReason(e.target.value)} />
      <div className="dim">Если ресурс уже дали, выберите «Восстановлено».</div>
      <Err text={a.error} />
      <div className="row"><button className="btn main danger" disabled={!reason.trim() || a.busy} onClick={() => void a.act(() => outages.cancel(p.o, reason.trim()), () => 'Запись отменена')}>Отменить запись</button><button className="btn" onClick={p.onBack}>Назад</button></div>
    </div>
  );
}

type Mode = '' | 'restore' | 'terms' | 'add' | 'cancel';

// Кнопки — по полю can из ядра: право, служба и состояние уже учтены.
export function CardActions({ o, add, onDone, onStale, onEdit }: Omit<FormProps, 'onBack'> & { add: Picked[]; onEdit: () => void }) {
  const [mode, setMode] = useState<Mode>(add.length && o.can.supplement ? 'add' : '');
  const a = useAct({ onDone, onStale });
  const form = { o, onDone, onStale, onBack: () => setMode('') };
  if (mode === 'restore') return <Restore {...form} />;
  if (mode === 'terms') return <Terms {...form} />;
  if (mode === 'add') return <Supplement {...form} add={add} />;
  if (mode === 'cancel') return <Cancel {...form} />;
  const { can } = o;
  if (!Object.values(can).some(Boolean)) return null;
  return (
    <div className="foot">
      <Err text={a.error} />
      {can.confirm && <button className="btn main" disabled={a.busy} onClick={() => void a.act(() => outages.confirm(o), () => 'Отключение подтверждено')}>{o.state === 'draft' ? 'Подтвердить' : 'Подтвердить новые места'}</button>}
      {can.restore && <button className={`btn ${can.confirm ? '' : 'main'}`} onClick={() => setMode('restore')}>Восстановлено</button>}
      <div className="sec">
        {can.terms && <button className="btn sm" onClick={() => setMode('terms')}>Сроки</button>}
        {can.edit && <button className="btn sm" onClick={onEdit}>Исправить</button>}
        {can.supplement && <button className="btn sm" onClick={() => setMode('add')}>Дополнить</button>}
        {can.cancel && <button className="btn sm warn" onClick={() => setMode('cancel')}>Отменить</button>}
      </div>
    </div>
  );
}
