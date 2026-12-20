import { useState } from 'react';
import { sessions, type LoginEvent, type SessionInfo } from '../../api/sessions';
import { errorText } from '../../api/errors';
import { useLoad } from '../../app/useLoad';
import { useRun } from '../tasks/actions/useRun';

const CLIENT: Record<string, string> = { web: 'Панель в браузере', android: 'Приложение на телефоне' };
const RESULT: Record<LoginEvent['result'], string> = { success: 'вошёл', wrong_password: 'неверный пароль', wrong_code: 'неверный код второго шага', locked: 'вход закрыт после ошибок' };
const when = (iso: string) => new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function End({ s, end, onDone }: { s: SessionInfo; end: (id: string) => Promise<void>; onDone: () => void }) {
  const r = useRun();
  return <>{r.error && <small className="t-late">{r.error} </small>}<button className="lnk" disabled={r.busy} onClick={() => void r.run(() => end(s.id), onDone)}>Завершить</button></>;
}

// Где выполнен вход: устройство, когда вошёл, последний запрос, адрес. Текущий вход завершить нельзя — для этого «Выйти».
export function SessionList({ load, end, endAll }: { load: () => Promise<SessionInfo[]>; end: (id: string) => Promise<void>; endAll?: () => Promise<void> }) {
  const data = useLoad(load);
  const all = useRun();
  const [sure, setSure] = useState(false);
  const list = data.data ?? [];
  return (
    <div className="sessions">
      {data.error != null && <div className="note" role="alert">{errorText(data.error)}</div>}
      {data.data && !list.length && <p className="dim">Действующих входов нет.</p>}
      {list.map((s) => (
        <div className="srow" key={s.id}>
          <span><b>{CLIENT[s.client] ?? s.client}</b>{s.current && <span className="duty">этот</span>}
            <small>вход {when(s.createdAt)}{s.lastSeenAt ? ` · был ${when(s.lastSeenAt)}` : ''}{s.ip ? ` · адрес ${s.ip}` : ''}</small></span>
          {!s.current && <End s={s} end={end} onDone={() => void data.reload()} />}
        </div>
      ))}
      {endAll && list.length > 0 && (
        <div className="row">
          {!sure ? <button className="btn sm warn" onClick={() => setSure(true)}>Завершить все входы</button> : <>
            <span>Сотрудника выкинет из панели и приложения, пароль останется тем же.</span>
            <button className="btn sm warn" disabled={all.busy} onClick={() => void all.run(endAll, () => { setSure(false); void data.reload(); })}>Да, завершить</button>
            <button className="btn sm" onClick={() => setSure(false)}>Нет</button></>}
          {all.error && <div className="note" role="alert">{all.error}</div>}
        </div>
      )}
    </div>
  );
}

// Попытки входа за 30 дней: видно, если кто-то подбирает пароль.
export function LoginList({ personId }: { personId: string }) {
  const data = useLoad(() => sessions.logins(personId));
  const list = data.data ?? [];
  return (
    <div className="sessions">
      {data.error != null && <div className="note" role="alert">{errorText(data.error)}</div>}
      {data.data && !list.length && <p className="dim">За 30 дней попыток не было.</p>}
      {list.slice(0, 20).map((e, i) => (
        <div className="srow" key={i}>
          <span>{when(e.at)} · <span className={e.result === 'success' ? '' : 'gap'}>{RESULT[e.result]}</span>
            <small>{[e.client ? CLIENT[e.client] ?? e.client : '', e.ip ? `адрес ${e.ip}` : ''].filter(Boolean).join(' · ')}</small></span>
        </div>
      ))}
      {list.length > 20 && <p className="dim small">Показаны последние 20 из {list.length}.</p>}
    </div>
  );
}
