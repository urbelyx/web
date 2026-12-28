import { useState } from 'react';
import type { Task } from '../../../api/types';
import type { TasksState } from '../useTasks';
import { actions } from './run';
import { useRun } from './useRun';

// Консультация и «решено по телефону» — не отмена, а «Без выезда» (resolve).
const REASONS = ['Повтор другой заявки', 'Ошибка при вводе', 'Житель отказался'];

export function Cancel({ t, st, onDone, onBack }: { t: Task; st: TasksState; onDone: (text: string) => void; onBack: () => void }) {
  // Заранее ничего не отмечено: иначе в историю попадёт причина, которую человек не выбирал.
  const [why, setWhy] = useState('');
  const r = useRun(() => void st.tasks.reload());
  return (
    <>
      <b>Почему отменить</b>
      <div className="opts" role="radiogroup" aria-label="Почему отменить">
        {REASONS.map((x) => <label key={x}><input type="radio" name="why" checked={why === x} onChange={() => setWhy(x)} /> {x}</label>)}
      </div>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <div className="row">
        <button className="btn main danger" disabled={!why || r.busy} onClick={() => void r.run((k) => actions.cancel(t, k, why), () => onDone('Заявка отменена'))}>Отменить заявку</button>
        <button className="btn" onClick={onBack}>Не отменять</button>
      </div>
    </>
  );
}
