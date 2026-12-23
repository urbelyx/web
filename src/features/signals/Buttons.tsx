import { useState } from 'react';
import { signals, type Signal } from '../../api/signals';
import { useRun } from '../tasks/actions/useRun';

/** Кнопки сигнала. Что показать, решает ядро: canAccept, canRelease, canConfirm. */
export function Buttons({ s, onDone }: { s: Signal; onDone: (text: string) => void }) {
  const [sure, setSure] = useState(false);
  const r = useRun();
  const act = (fn: (id: string, key: string) => Promise<void>, text: string) => void r.run((k) => fn(s.id, k), () => { setSure(false); onDone(text); });
  if (!s.canAccept && !s.canRelease && !s.canConfirm) return null;
  return (
    <div className="sigbtn">
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      {sure ? <>
        <span>Снять пометку аварии? Заявка останется и пойдёт обычным порядком.</span>
        <button className="btn sm warn" disabled={r.busy} onClick={() => act(signals.dismiss, 'Пометка аварии снята')}>Да, снять</button>
        <button className="btn sm" onClick={() => setSure(false)}>Нет</button>
      </> : <>
        {s.canAccept && <button className="btn sm main" disabled={r.busy} onClick={() => act(signals.accept, 'Сигнал принят')}>{s.kind === 'unclassified' ? 'Взять на разбор' : 'Принять'}</button>}
        {s.canRelease && <button className="btn sm" disabled={r.busy} onClick={() => act(signals.release, 'Сигнал передан дальше')}>Передать дальше</button>}
        {s.canConfirm && !s.confirmed && <button className="btn sm" disabled={r.busy} onClick={() => act(signals.confirm, 'Авария подтверждена')}>Подтвердить аварию</button>}
        {s.canConfirm && <button className="btn sm" disabled={r.busy} onClick={() => setSure(true)}>Не авария</button>}
      </>}
    </div>
  );
}
