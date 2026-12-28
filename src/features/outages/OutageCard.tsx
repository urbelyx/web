import type { Outage } from '../../api/outages';
import { outages } from '../../api/outages';
import type { Can } from '../../app/rights';
import { useLoad } from '../../app/useLoad';
import { when } from '../tasks/format';
import { CardActions } from './CardActions';
import type { Picked } from './Places';
import { Reports } from './Reports';
import { byHouse, day, eventText, KIND, partText, RESOURCE, SOURCE, stateOf } from './text';

function PlacesList({ o }: { o: Outage }) {
  return (
    <div className="hist">
      <h3>Где отключено</h3>
      {byHouse(o.places).map((h) => (
        <p key={h.houseId} className="small"><b>{h.address}</b>
          {h.places.map((p) => <span key={p.id} className="part">{partText(p)}{p.restoredAt ? <span className="badge b-done">дали {day(p.restoredAt)}</span> : !p.confirmed && o.state === 'confirmed' ? <span className="badge b-need">ждёт подтверждения</span> : null}</span>)}
        </p>
      ))}
    </div>
  );
}

function Past({ o }: { o: Outage }) {
  const h = useLoad(() => outages.history(o));
  return (
    <div className="hist">
      <h3>История</h3>
      {!h.data ? <div className="dim">{h.error ? 'История сейчас недоступна.' : 'Загружается…'}</div>
        : [...h.data].reverse().map((e, i) => <div key={i}><span>{when(e.at, h.at ?? 0)}</span><span>{eventText(e)} <span className="who">{e.actorName ?? 'программа'}</span></span></div>)}
    </div>
  );
}

interface Props { o: Outage; can: Can; add: Picked[]; onClose: () => void; onDone: (o: Outage | null, text: string) => void; onStale: () => void; onEdit: () => void }

export function OutageCard({ o, can, add, onClose, onDone, onStale, onEdit }: Props) {
  const [text, cls] = stateOf(o);
  const start = o.actualStartAt ?? o.plannedStartAt;
  return (
    <>
      <div className="shade open" onClick={onClose} />
      <aside className="card open" aria-label="Карточка отключения">
        <button className="x" onClick={onClose} title="Закрыть">×</button>
        <div className="in">
          <h2>{RESOURCE[o.resource]}</h2>
          <span className={`badge ${cls}`}>{text}</span>
          <div className="q full">{o.reason}</div>
          <dl>
            <dt>Вид</dt><dd>{KIND[o.kind]}</dd>
            <dt>{o.actualStartAt ? 'Началось' : 'Начнётся'}</dt><dd>{day(start)}</dd>
            <dt>Срок</dt><dd className={o.overdue ? 't-late' : ''}>{day(o.plannedEndAt) ?? 'неизвестен'}</dd>
            {o.actualEndAt && <><dt>Дали</dt><dd>{day(o.actualEndAt)}</dd></>}
            <dt>Отвечает</dt><dd>{o.serviceName}</dd>
            <dt>Источник</dt><dd>{SOURCE[o.source.kind]}{o.source.note && `, ${o.source.note}`}</dd>
            {o.cancelReason && <><dt>Отменено</dt><dd>{o.cancelReason}</dd></>}
          </dl>
          {o.overdue && <div className="note">Срок прошёл, но восстановление не отмечено. Уточните и укажите новый срок либо отметьте восстановление.</div>}
          <PlacesList o={o} />
          <Reports o={o} canLink={can('tasks.resolve')} canRepair={can('tasks.assign')} onDone={(t) => onDone(null, t)} />
          <Past key={o.version} o={o} />
        </div>
        <CardActions key={`${o.id}:${o.version}`} o={o} add={add} onDone={onDone} onStale={onStale} onEdit={onEdit} />
      </aside>
    </>
  );
}
