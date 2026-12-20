import { useState } from 'react';
import type { Task } from '../../../api/types';
import type { Can } from '../../../app/rights';
import { Assign } from '../actions/Assign';
import { Cancel } from '../actions/Cancel';
import { Classify } from '../actions/Classify';
import { actions } from '../actions/run';
import { useRun } from '../actions/useRun';
import { isOpen } from '../model';
import type { TasksState } from '../useTasks';

type Mode = '' | 'assign' | 'cancel';

// Кнопки по правам и состоянию заявки. Чего нет в договоре — того здесь нет.
export function Actions({ t, st, can, onDone }: { t: Task; st: TasksState; can: Can; onDone: (text: string) => void }) {
  const [mode, setMode] = useState<Mode>('');
  const r = useRun();
  const back = () => setMode('');
  if (!isOpen(t)) return null;
  if (mode === 'assign') return <div className="foot"><Assign t={t} st={st} onDone={onDone} onBack={back} /></div>;
  if (mode === 'cancel') return <div className="foot"><Cancel t={t} onDone={onDone} onBack={back} /></div>;
  if (t.status === 'done') {
    if (!can('tasks.confirm')) return null;
    return (
      <div className="foot">
        {r.error && <div className="note" role="alert">{r.error}</div>}
        <button className="btn main" disabled={r.busy} onClick={() => void r.run(() => actions.confirm(t.id), () => onDone('Подтверждено, заявка закрыта'))}>Подтвердить</button>
      </div>
    );
  }
  const canAssign = can('tasks.assign');
  const cancel = can('tasks.cancel') && <button className="btn sm warn" onClick={() => setMode('cancel')}>Отменить</button>;
  if (!t.workTypeId && canAssign) {
    return <div className="foot"><Classify t={t} st={st} onDone={onDone} />{cancel && <div className="row">{cancel}</div>}</div>;
  }
  if (!canAssign && !cancel) return null;
  return (
    <div className="foot">
      {canAssign && t.status !== 'in_progress' && <button className="btn main" onClick={() => setMode('assign')}>{t.assigneeId ? 'Отдать другому' : 'Отдать исполнителю'}</button>}
      {cancel && <div className="row">{cancel}</div>}
    </div>
  );
}
