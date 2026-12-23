import { useState } from 'react';
import type { Task } from '../../../api/types';
import type { Can } from '../../../app/rights';
import { Assign } from '../actions/Assign';
import { Cancel } from '../actions/Cancel';
import { Classify } from '../actions/Classify';
import { Resolve } from '../actions/Resolve';
import { Return } from '../actions/Return';
import { OutageCheck } from '../actions/OutageCheck';
import { actions } from '../actions/run';
import { Transfer } from '../actions/Transfer';
import { useRun } from '../actions/useRun';
import { isOpen } from '../model';
import type { TasksState } from '../useTasks';

type Mode = '' | 'assign' | 'cancel' | 'resolve' | 'transfer' | 'return';
interface Props { t: Task; st: TasksState; can: Can; onDone: (text: string) => void }

// Выполнена — подтвердить или вернуть. Права и состояние проверяет ядро; здесь только не показываем лишнего.
function Done({ t, st, onDone, onReturn }: { t: Task; st: TasksState; onDone: (text: string) => void; onReturn: () => void }) {
  const r = useRun(() => void st.tasks.reload());
  return (
    <div className="foot">
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <button className="btn main" disabled={r.busy} onClick={() => void r.run((k) => actions.confirm(t, k), () => onDone('Подтверждено, заявка закрыта'))}>Подтвердить</button>
      <div className="sec"><button className="btn sm" onClick={onReturn}>Вернуть на доработку</button></div>
    </div>
  );
}

// Вторые кнопки: другая служба, без выезда, отменить.
function Secondary({ t, can, set }: { t: Task; can: Can; set: (m: Mode) => void }) {
  const transfer = can('tasks.assign') && t.status !== 'done';
  const resolve = can('tasks.resolve') && (t.status === 'new' || t.status === 'assigned');
  const cancel = can('tasks.cancel');
  if (!transfer && !resolve && !cancel) return null;
  return (
    <div className="sec">
      {transfer && <button className="btn sm" onClick={() => set('transfer')}>Другая служба</button>}
      {resolve && <button className="btn sm" onClick={() => set('resolve')}>Без выезда</button>}
      {cancel && <button className="btn sm warn" onClick={() => set('cancel')}>Отменить</button>}
    </div>
  );
}

export function Actions({ t, st, can, onDone }: Props) {
  const [mode, setMode] = useState<Mode>('');
  const back = () => setMode('');
  // Ждёт проверки или уже закрыта как отключение: сначала решение диспетчера, исполнителя пока не назначают.
  const linked = t.outage?.link === 'linked' && t.status === 'closed' && can('tasks.assign');
  if (linked || (t.outage?.link === 'check' && t.status === 'new' && mode !== 'cancel')) {
    return <div className="foot"><OutageCheck t={t} st={st} can={can} onDone={onDone} />{!linked && can('tasks.cancel') && <div className="sec"><button className="btn sm warn" onClick={() => setMode('cancel')}>Отменить</button></div>}</div>;
  }
  if (!isOpen(t)) return null;
  const form = { t, st, onDone, onBack: back };
  if (mode === 'assign') return <div className="foot"><Assign {...form} /></div>;
  if (mode === 'cancel') return <div className="foot"><Cancel {...form} /></div>;
  if (mode === 'resolve') return <div className="foot"><Resolve {...form} /></div>;
  if (mode === 'transfer') return <div className="foot"><Transfer {...form} /></div>;
  if (mode === 'return') return <div className="foot"><Return {...form} /></div>;
  if (t.status === 'done') return can('tasks.confirm') ? <Done t={t} st={st} onDone={onDone} onReturn={() => setMode('return')} /> : null;
  const canAssign = can('tasks.assign');
  if (!t.workTypeId && canAssign) return <div className="foot"><Classify t={t} st={st} onDone={onDone} /><Secondary t={t} can={can} set={setMode} /></div>;
  const main = canAssign && t.status !== 'in_progress';
  return (
    <div className="foot">
      {main && <button className="btn main" onClick={() => setMode('assign')}>{t.assigneeId ? 'Отдать другому' : 'Отдать исполнителю'}</button>}
      <Secondary t={t} can={can} set={setMode} />
    </div>
  );
}
