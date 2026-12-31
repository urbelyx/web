import { useState } from 'react';
import type { Task } from '../../../api/types';
import type { Can } from '../../../app/rights';
import type { TasksState } from '../useTasks';
import { actions } from './run';
import { useRun } from './useRun';

/** Сразу, без согласия другой службы, передаёт только диспетчер. Начальник и заместитель просят (AskTransfer). */
export const transferTargets = (t: Task, st: TasksState, can: Can) =>
  (can.org('tasks.handover') ? st.dir.data?.services ?? [] : []).filter((s) => s.id !== t.serviceId && !s.isDefault);

/** Можно ли попросить другую службу: заявка ещё не сдана, не старая, открытой просьбы нет. */
export const canAsk = (t: Task, can: Can) => !can.org('tasks.handover') && can.task('tasks.handover', t) && t.status !== 'done' && !t.quiet && !t.handover;

// Передать в другую службу (другой ЖЭУ, Аварийная, Электрослужба). Исполнитель снимается, доставку делает ядро.
export function Transfer({ t, st, can, onDone, onBack }: { t: Task; st: TasksState; can: Can; onDone: (text: string) => void; onBack: () => void }) {
  const services = transferTargets(t, st, can);
  const [svc, setSvc] = useState(services[0]?.id ?? '');
  const [reason, setReason] = useState('');
  const r = useRun(() => void st.tasks.reload());
  if (!services.length) return <div className="note">Других служб нет. <button className="lnk" onClick={onBack}>Назад</button></div>;
  return (
    <>
      <b>В какую службу</b>
      <div className="opts" role="radiogroup">
        {services.map((s) => <label key={s.id}><input type="radio" name="svc" checked={svc === s.id} onChange={() => setSvc(s.id)} /> {s.title}</label>)}
      </div>
      <textarea rows={2} maxLength={500} placeholder="Почему (например: передано аварийной устно)" aria-label="Почему передать" value={reason} onChange={(e) => setReason(e.target.value)} />
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <div className="row">
        <button className="btn main" disabled={!svc || !reason.trim() || r.busy} onClick={() => void r.run((k) => actions.transfer(t, k, svc, reason.trim()), () => onDone(`Передано: ${st.names.service(svc)}`))}>{reason.trim() ? 'Передать' : 'Напишите, почему'}</button>
        <button className="btn" onClick={onBack}>Назад</button>
      </div>
    </>
  );
}
