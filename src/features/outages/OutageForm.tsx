import { useState } from 'react';
import { existingOf, outages, type Notice, type Outage, type OutageCreate } from '../../api/outages';
import type { Service } from '../../api/types';
import { useRun } from '../tasks/actions/useRun';
import { picked, Places, placesOf, type Picked } from './Places';
import { byHouse, day, fromField, KIND, RESOURCE, SOURCE, stateOf, toField } from './text';

type Resource = Outage['resource'];
type Kind = Outage['kind'];
type SourceKind = Outage['source']['kind'];
const SOURCES: SourceKind[] = ['dispatcher', 'supplier', 'resident', 'accounting', 'other'];

interface Fields { resource: Resource | ''; kind: Kind; reason: string; source: SourceKind; note: string; service: string; from: string; to: string; places: Picked[] }

function start(edit: Outage | null, n: Notice | null): Fields {
  if (edit) {
    return { resource: edit.resource, kind: edit.kind, reason: edit.reason, source: edit.source.kind, note: edit.source.note ?? '', service: edit.serviceId,
      from: toField(edit.kind === 'planned' ? edit.plannedStartAt : edit.actualStartAt), to: toField(edit.plannedEndAt),
      places: byHouse(edit.places).map((h) => ({ houseId: h.houseId, address: h.address,
        entrances: h.places.filter((p) => p.part === 'entrance').map((p) => p.name).join(', '), risers: h.places.filter((p) => p.part === 'riser').map((p) => p.name).join(', ') })) };
  }
  return { resource: '', kind: n ? 'planned' : 'emergency', reason: '', source: n ? 'accounting' : 'dispatcher', note: '', service: '',
    from: n ? '' : toField(new Date().toISOString()), to: '', places: n?.houseId ? [picked(n.houseId, n.addressText)] : [] };
}

function bodyOf(f: Fields): Omit<OutageCreate, 'noticeId'> {
  const from = fromField(f.from);
  return { resource: f.resource as Resource, kind: f.kind, reason: f.reason.trim(), source: { kind: f.source, note: f.note.trim() || null },
    ...(f.service && { serviceId: f.service }), plannedStartAt: f.kind === 'planned' ? from : null, actualStartAt: f.kind === 'emergency' ? from : null,
    plannedEndAt: fromField(f.to), places: placesOf(f.places) };
}

/** Уже зарегистрированное отключение: открыть и дополнить вместо второй записи. */
function Existing({ list, onOpen }: { list: Outage[]; onOpen: (o: Outage) => void }) {
  if (!list.length) return null;
  return (
    <div className="note locked" role="alert">
      <span>Такое отключение уже зарегистрировано. Вторую запись делать не нужно, дополните эту.</span>
      {list.map((o) => <button key={o.id} className="btn sm" onClick={() => onOpen(o)}>{RESOURCE[o.resource]}, {byHouse(o.places)[0]?.address}{byHouse(o.places).length > 1 && ` и ещё ${byHouse(o.places).length - 1}`} · {stateOf(o)[0].toLowerCase()}</button>)}
    </div>
  );
}

interface Props { edit?: Outage; notice?: Notice; services: Service[]; onClose: () => void; onDone: (o: Outage, text: string) => void; onExisting: (o: Outage, add: Picked[]) => void }

// Регистрация отключения или исправление черновика. Подтверждает его тот, у кого есть это право.
export function OutageForm({ edit, notice, services, onClose, onDone, onExisting }: Props) {
  const [f, setF] = useState(() => start(edit ?? null, notice ?? null));
  const [found, setFound] = useState<Outage[]>([]);
  const r = useRun();
  const set = (over: Partial<Fields>) => setF({ ...f, ...over });
  const ready = f.resource && f.reason.trim() && f.places.length > 0 && f.from;
  const save = () => {
    setFound([]);
    void r.run(async () => {
      try {
        const o = edit ? await outages.update(edit, bodyOf(f)) : await outages.create({ ...bodyOf(f), ...(notice && { noticeId: notice.id }) });
        onDone(o, edit ? 'Исправлено' : 'Отключение зарегистрировано, ждёт подтверждения');
      } catch (e) { setFound(existingOf(e)); throw e; }
    }, () => undefined);
  };
  return (
    <aside className="card open" aria-label={edit ? 'Исправить отключение' : 'Новое отключение'}>
      <button className="x" onClick={onClose} title="Закрыть">×</button>
      <div className="in">
        <h2>{edit ? 'Исправить отключение' : 'Новое отключение'}</h2>
        {notice && <div className="q full">Из СТЭК, {day(notice.receivedAt)}: {notice.text || notice.title}</div>}
        <div className="form">
          <label>Что отключено<select value={f.resource} onChange={(e) => set({ resource: e.target.value as Resource })}><option value="">— выберите —</option>{(Object.keys(RESOURCE) as Resource[]).map((k) => <option key={k} value={k}>{RESOURCE[k]}</option>)}</select></label>
          <label>Вид<select value={f.kind} onChange={(e) => set({ kind: e.target.value as Kind })}>{(Object.keys(KIND) as Kind[]).map((k) => <option key={k} value={k}>{KIND[k]}</option>)}</select></label>
          <Places list={f.places} onChange={(places) => set({ places })} />
          <label>Причина<textarea rows={2} maxLength={500} value={f.reason} placeholder="Эти слова увидит житель" onChange={(e) => set({ reason: e.target.value })} /></label>
          <label>{f.kind === 'planned' ? 'Начнётся' : 'Началось'}<input type="datetime-local" value={f.from} onChange={(e) => set({ from: e.target.value })} /></label>
          <label>Срок восстановления<input type="datetime-local" value={f.to} onChange={(e) => set({ to: e.target.value })} /></label>
          {!f.to && <div className="dim small">Срок неизвестен — оставьте пустым. Жителю так и скажем.</div>}
          <label>Ответственная служба<select value={f.service} onChange={(e) => set({ service: e.target.value })}><option value="">Участок дома</option>{services.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
          <label>Откуда известно<select value={f.source} onChange={(e) => set({ source: e.target.value as SourceKind })}>{[...new Set([...SOURCES, f.source])].map((k) => <option key={k} value={k}>{SOURCE[k]}</option>)}</select></label>
          <label>Кто сообщил, номер телефонограммы<input value={f.note} maxLength={300} onChange={(e) => set({ note: e.target.value })} /></label>
        </div>
        <Existing list={found} onOpen={(o) => onExisting(o, f.places)} />
      </div>
      <div className="foot">
        {r.error && !found.length && <div className="note" role="alert">{r.error}</div>}
        <button className="btn main" disabled={!ready || r.busy} onClick={save}>{edit ? 'Сохранить' : 'Зарегистрировать'}</button>
        <button className="btn" onClick={onClose}>Назад</button>
      </div>
    </aside>
  );
}
