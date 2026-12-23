import { useState } from 'react';
import type { Task } from '../../../api/types';
import type { Can } from '../../../app/rights';
import { Assign } from '../actions/Assign';
import { Cancel } from '../actions/Cancel';
import { Classify } from '../actions/Classify';
import { Handover } from '../actions/Handover';
import { Resolve } from '../actions/Resolve';
import { Return } from '../actions/Return';
import { actions } from '../actions/run';
import { Transfer, transferTargets } from '../actions/Transfer';
import { useRun } from '../actions/useRun';
import { isOpen } from '../model';
import type { TasksState } from '../useTasks';

type Mode = '' | 'assign' | 'cancel' | 'resolve' | 'handover' | 'transfer' | 'return';
interface Props { t: Task; st: TasksState; can: Can; onDone: (text: string) => void }

// Выполнена — подтвердить или вернуть. Права и состояние проверяет ядро; здесь только не показываем лишнего.
function Done({ t, st, can, onDone, onReturn }: { t: Task; st: TasksState; can: Can; onDone: (text: string) => void; onReturn: () => void }) {
  const r = useRun(() => void st.tasks.reload());
  // Свою работу человек не принимает (владелец, 23.12).
  if (can.self(t.assigneeId)) return <div className="foot"><div className="note" role="status">Это ваша работа. Принять её должен другой сотрудник.</div></div>;
  return (
    <div className="foot">
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <button className="btn main" disabled={r.busy} onClick={() => void r.run((k) => actions.confirm(t, k), () => onDone('Подтверждено, заявка закрыта'))}>Подтвердить</button>
      <div className="sec"><button className="btn sm" onClick={onReturn}>Вернуть на доработку</button></div>
    </div>
  );
}

// Вторые кнопки: другая служба, без выезда, отменить.
function Secondary({ t, st, can, set }: { t: Task; st: TasksState; can: Can; set: (m: Mode) => void }) {
  const transfer = t.status !== 'done' && transferTargets(t, st, can).length > 0;
  const resolve = can.task('tasks.resolve', t) && (t.status === 'new' || t.status === 'assigned');
  const other = resolve && can('services.view') && !t.quiet && !t.emergencyGroup;
  const cancel = can.task('tasks.cancel', t);
  if (!transfer && !resolve && !cancel) return null;
  return (
    <div className="sec">
      {transfer && <button className="btn sm" onClick={() => set('transfer')}>Другая служба</button>}
      {resolve && <button className="btn sm" onClick={() => set('resolve')}>Без выезда</button>}
      {other && <button className="btn sm" onClick={() => set('handover')}>Другая организация</button>}
      {cancel && <button className="btn sm warn" onClick={() => set('cancel')}>Отменить</button>}
    </div>
  );
}

export function Actions({ t, st, can, onDone }: Props) {
  const [mode, setMode] = useState<Mode>('');
  const back = () => setMode('');
  if (!isOpen(t)) return null;
  const form = { t, st, can, onDone, onBack: back };
  if (mode === 'assign') return <div className="foot"><Assign {...form} /></div>;
  if (mode === 'cancel') return <div className="foot"><Cancel {...form} /></div>;
  if (mode === 'resolve') return <div className="foot"><Resolve {...form} /></div>;
  if (mode === 'handover') return <div className="foot"><Handover t={t} st={st} onDone={onDone} onBack={back} /></div>;
  if (mode === 'transfer') return <div className="foot"><Transfer {...form} /></div>;
  if (mode === 'return') return <div className="foot"><Return {...form} /></div>;
  if (t.status === 'done') return can.task('tasks.confirm', t) ? <Done t={t} st={st} can={can} onDone={onDone} onReturn={() => setMode('return')} /> : null;
  const canAssign = can.task('tasks.assign', t);
  if (!t.workTypeId && canAssign) return <div className="foot"><Classify t={t} st={st} can={can} onDone={onDone} /><Secondary t={t} st={st} can={can} set={setMode} /></div>;
  const main = canAssign && t.status !== 'in_progress';
  return (
    <div className="foot">
      {main && <button className="btn main" onClick={() => setMode('assign')}>{t.assigneeId ? 'Отдать другому' : 'Отдать исполнителю'}</button>}
      <Secondary t={t} st={st} can={can} set={setMode} />
    </div>
  );
}
