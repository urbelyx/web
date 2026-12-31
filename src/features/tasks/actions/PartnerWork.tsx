import { useState } from 'react';
import { endPartnerWork, type PartnerWorkOutcome } from '../../../api/partners';
import type { Task } from '../../../api/types';
import type { TasksState } from '../useTasks';
import { useRun } from './useRun';

const OUTCOME: [PartnerWorkOutcome, string, string][] = [
  ['finished', 'Закончила', 'Отмечено: организация закончила. Проверьте результат'],
  ['refused', 'Отказалась', 'Отмечено: организация отказалась. Заявка у нашей службы'],
  ['silent', 'Не отвечает', 'Отмечено: организация не отвечает. Заявка у нашей службы'],
];

/** Работу делает другая организация: чем кончилось. Заявку это не закрывает. */
export function PartnerWork({ t, st, onDone }: { t: Task; st: TasksState; onDone: (text: string) => void }) {
  const [note, setNote] = useState('');
  const r = useRun(() => void st.tasks.reload());
  if (!t.partnerWork) return null;
  return (
    <>
      <b>Работу делает {t.partnerWork.partnerTitle}</b>
      <textarea rows={2} maxLength={2000} placeholder="Что сказали, необязательно" aria-label="Что сказали" value={note} onChange={(e) => setNote(e.target.value)} />
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <div className="sec">
        {OUTCOME.map(([code, label, said]) => <button key={code} className="btn sm" disabled={r.busy} onClick={() => void r.run((k) => endPartnerWork(t, k, code, note.trim()), () => onDone(said))}>{label}</button>)}
      </div>
    </>
  );
}
