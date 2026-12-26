import { useState } from 'react';
import type { Task } from '../../../api/types';
import type { TasksState } from '../useTasks';
import type { Can } from '../../../app/rights';
import { canAsk, transferTargets } from './Transfer';
import { actions, type ResolveKind } from './run';
import { useRun } from './useRun';

// «Без выезда»: работа не нужна. Устная передача аварийной — это не сюда, а «Другая служба».
const KINDS: [ResolveKind, string][] = [['consultation', 'Консультация, работа не нужна'], ['solved_by_phone', 'Решено по телефону']];

export function Resolve({ t, st, can, onDone, onBack }: { t: Task; st: TasksState; can: Can; onDone: (text: string) => void; onBack: () => void }) {
  const [kind, setKind] = useState<ResolveKind>('consultation');
  const [note, setNote] = useState('');
  const r = useRun(() => void st.tasks.reload());
  return (
    <>
      <b>Закрыть без выезда</b>
      <div className="opts" role="radiogroup">
        {KINDS.map(([k, text]) => <label key={k}><input type="radio" name="kind" checked={kind === k} onChange={() => setKind(k)} /> {text}</label>)}
      </div>
      <textarea rows={2} maxLength={2000} placeholder="Что ответили жителю" aria-label="Что ответили жителю" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="dim">{t.handover ? 'Заявку уже просят передать другой службе. Закрывайте, только если работа не нужна.'
        : canAsk(t, can) || transferTargets(t, st, can).length ? 'Передали аварийной или электрикам устно — выберите «Другая служба».' : 'Работу делает другая служба — не закрывайте, сообщите диспетчеру: передаёт он.'}</div>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <div className="row">
        <button className="btn main" disabled={!note.trim() || r.busy} onClick={() => void r.run((k) => actions.resolve(t, k, kind, note.trim()), () => onDone('Закрыто без выезда'))}>Закрыть</button>
        <button className="btn" onClick={onBack}>Назад</button>
      </div>
    </>
  );
}
