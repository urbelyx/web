import { useState } from 'react';
import type { Task } from '../../../api/types';
import type { TasksState } from '../useTasks';
import { actions } from './run';
import { useRun } from './useRun';

// Вернуть на доработку: причину увидит исполнитель.
export function Return({ t, st, onDone, onBack }: { t: Task; st: TasksState; onDone: (text: string) => void; onBack: () => void }) {
  const [reason, setReason] = useState('');
  const r = useRun(() => void st.tasks.reload());
  return (
    <>
      <b>Что не так</b>
      <textarea rows={3} maxLength={500} placeholder="Это увидит исполнитель" aria-label="Что не так" value={reason} onChange={(e) => setReason(e.target.value)} />
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <div className="row">
        <button className="btn main danger" disabled={!reason.trim() || r.busy} onClick={() => void r.run((k) => actions.back(t, k, reason.trim()), () => onDone('Возвращено на доработку'))}>{reason.trim() ? 'Вернуть' : 'Напишите, что не так'}</button>
        <button className="btn" onClick={onBack}>Назад</button>
      </div>
    </>
  );
}
