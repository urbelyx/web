import { useState } from 'react';
import { devices, type DeviceInfo } from '../../api/devices';
import { errorText } from '../../api/errors';
import { useLoad } from '../../app/useLoad';
import { brand } from '../../ui/brand';
import { useSettled } from '../../ui/useSettled';
import { useRun } from '../tasks/actions/useRun';

const when = (iso: string) => new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function Approve({ d, onDone }: { d: DeviceInfo; onDone: (text: string) => void }) {
  const r = useRun();
  return <>
    {r.error && <small className="t-late">{r.error} </small>}
    <button className="btn sm main" disabled={r.busy || !d.personId} onClick={() => void r.run(() => devices.approve(d.personId ?? '', d.id), () => onDone(`Телефон подтверждён: ${d.personName ?? ''}`))}>Подтвердить</button>
  </>;
}

// Над списком сотрудников: новые телефоны ждут подтверждения. Пока не подтвердили — сотрудник в приложении только ждёт.
export function PendingDevices({ onDone }: { onDone: (text: string) => void }) {
  const data = useLoad(devices.pending, 60_000);
  const list = data.data ?? [];
  const moving = useSettled(data.data ? 'list' : '', list.map((d) => d.id).join('|'));
  if (!list.length) return null;
  return (
    <div className={moving ? 'box moving' : 'box'}>
      <h2 className="h">Телефоны ждут подтверждения<span className="dim"> · {list.length}</span></h2>
      <p className="dim">Сотрудник вошёл в приложение «{brand}» с нового телефона. Подтвердите, если это его телефон: например, он сам позвонил или подошёл.</p>
      <div className="sessions">
        {list.map((d) => (
          <div className="srow" key={d.id}>
            <span><b>{d.personName ?? '—'}</b><small>{d.name} · с {when(d.createdAt)}</small></span>
            <Approve d={d} onDone={(t) => { onDone(t); void data.reload(); }} />
          </div>
        ))}
      </div>
    </div>
  );
}

function Remove({ personId, d, onDone }: { personId: string; d: DeviceInfo; onDone: () => void }) {
  const [sure, setSure] = useState(false);
  const r = useRun();
  if (!sure) return <button className="lnk" onClick={() => setSure(true)}>Отвязать</button>;
  return <span className="row2">
    <span>Телефон выйдет из приложения. Снова войти с него можно будет только после нового подтверждения.</span>
    {r.error && <small className="t-late">{r.error}</small>}
    <button className="btn sm warn" disabled={r.busy} onClick={() => void r.run(() => devices.remove(personId, d.id), () => { setSure(false); onDone(); })}>Да, отвязать</button>
    <button className="btn sm" onClick={() => setSure(false)}>Нет</button>
  </span>;
}

// В карточке сотрудника: его телефоны с приложением. Потерял телефон — отвязать.
export function PersonDevices({ personId, onSaved }: { personId: string; onSaved: (text: string) => void }) {
  const data = useLoad(() => devices.of(personId));
  const list = data.data ?? [];
  const reload = (t: string) => { onSaved(t); void data.reload(); };
  return (
    <div className="sessions">
      {data.error != null && <div className="note" role="alert">{errorText(data.error)}</div>}
      {data.data && !list.length && <p className="dim">Приложение ещё не входило ни с одного телефона.</p>}
      {list.map((d) => (
        <div className="srow" key={d.id}>
          <span><b>{d.name}</b>{d.state === 'pending' ? <span className="gap"> ждёт подтверждения</span> : null}
            <small>с {when(d.createdAt)}{d.lastSeenAt ? ` · был ${when(d.lastSeenAt)}` : ''}</small></span>
          {d.state === 'pending' && <Approve d={{ ...d, personId }} onDone={reload} />}
          <Remove personId={personId} d={d} onDone={() => reload('Телефон отвязан')} />
        </div>
      ))}
    </div>
  );
}
