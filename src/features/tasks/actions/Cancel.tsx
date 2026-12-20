import { useState } from 'react';
import type { Task } from '../../../api/types';
import { actions } from './run';
import { useRun } from './useRun';

const REASONS = ['Повтор другой заявки', 'Ошибка при вводе', 'Житель отказался', 'Работа не нужна (консультация)'];

export function Cancel({ t, onDone, onBack }: { t: Task; onDone: (text: string) => void; onBack: () => void }) {
  const [why, setWhy] = useState(REASONS[0]!);
  const r = useRun();
  return (
    <>
      <b>Почему отменить</b>
      <div className="opts" role="radiogroup">
        {REASONS.map((x) => <label key={x}><input type="radio" name="why" checked={why === x} onChange={() => setWhy(x)} /> {x}</label>)}
      </div>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <div className="row">
        <button className="btn main danger" disabled={r.busy} onClick={() => void r.run(() => actions.cancel(t.id, why), () => onDone('Заявка отменена'))}>Отменить заявку</button>
        <button className="btn" onClick={onBack}>Не отменять</button>
      </div>
    </>
  );
}
