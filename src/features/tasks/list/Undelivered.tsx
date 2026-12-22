import { useState } from 'react';
import { failed, type FailedMessage } from '../../../api/failed';
import { useLoad } from '../../../app/useLoad';
import { plural, when } from '../format';
import { useRun } from '../actions/useRun';

function Item({ m, now, onOpen, onDone }: { m: FailedMessage; now: number; onOpen: (id: string) => void; onDone: () => void }) {
  const r = useRun();
  return (
    <li>
      <div><b>{m.taskNumber ? <button className="lnk" onClick={() => m.taskId && onOpen(m.taskId)}>№{m.taskNumber}</button> : 'Без заявки'}</b>
        <span className="dim"> · {when(m.failedAt, now)}, попыток {m.attempts}{m.error ? ` · ${m.error}` : ''}</span></div>
      <div className="txt">{m.text}</div>
      {r.error && <div className="t-late">{r.error}</div>}
      <button className="btn sm" disabled={r.busy} onClick={() => void r.run(() => failed.retry(m.id), onDone)}>Отправить ещё раз</button>
    </li>
  );
}

/** Сообщения жителям, которые бот не смог доставить. Видно диспетчеру над списком заявок; повтор — вручную. */
export function Undelivered({ onOpen }: { onOpen: (id: string) => void }) {
  const data = useLoad(failed.list, 60_000);
  const [open, setOpen] = useState(false);
  const list = data.data ?? [];
  if (!list.length) return null;
  const now = data.at ?? 0;
  return (
    <div className="alert warn undel" role="status">
      <span><b>Не доставлено жителям:</b> {list.length} {plural(list.length, 'сообщение', 'сообщения', 'сообщений')}. Бот не смог отправить в MAX.</span>
      <button className="btn" onClick={() => setOpen(!open)}>{open ? 'Скрыть' : 'Показать'}</button>
      {open && <ul>{list.map((m) => <Item key={m.id} m={m} now={now} onOpen={onOpen} onDone={() => void data.reload()} />)}</ul>}
    </div>
  );
}
