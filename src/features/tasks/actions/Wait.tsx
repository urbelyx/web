import { useState } from 'react';
import type { Task } from '../../../api/types';
import type { Can } from '../../../app/rights';
import type { TasksState } from '../useTasks';
import { canWait, dayAfter, WAIT_HINT, WAIT_REASON, waitDays, waitText } from '../wait';
import { actions, type WaitReason } from './run';
import { useRun } from './useRun';

interface Props { t: Task; st: TasksState; onDone: (text: string) => void }

/** Отложить или изменить день. Причину и день заранее не отмечаем: их выбирает человек. */
export function Wait({ t, st, can, onDone, onBack }: Props & { can: Can; onBack: () => void }) {
  const [reason, setReason] = useState<WaitReason | ''>(t.wait?.reason ?? '');
  const [until, setUntil] = useState(t.wait?.until ?? '');
  const [note, setNote] = useState(t.wait?.note ?? '');
  const r = useRun(() => void st.tasks.reload());
  const tomorrow = dayAfter(1, st.now);
  const days = waitDays(t, can);
  const last = dayAfter(days, st.now);
  const late = days > 30 ? 'День возврата — не позже чем через год' : 'Дольше 30 дней откладывает только начальник службы';
  const problem = !reason ? 'Выберите причину' : !until ? 'Выберите день' : until < tomorrow ? 'День возврата — не раньше завтрашнего' : until > last ? late : '';
  const send = () => {
    if (!reason) return;
    let kept = true;
    void r.run(async (k) => { kept = await actions.wait(t, k, { reason, until, note: note.trim() }); },
      // Об опасности написали в пояснении: ядро такую заявку не откладывает, а зовёт людей.
      () => onDone(kept ? `Отложено: ${waitText(reason, until)}` : 'Не отложено: в пояснении названа опасность, ответственных уже вызывают'));
  };
  return (
    <>
      <b>{t.wait ? 'Изменить ожидание' : 'Отложить заявку'}</b>
      <div className="opts" role="radiogroup" aria-label="Чего ждём">
        {WAIT_REASON.map(([code, label]) => <label key={code}><input type="radio" name="wait" checked={reason === code} onChange={() => setReason(code)} /> {label}</label>)}
      </div>
      <label className="day">Вернуться к заявке <input type="date" min={tomorrow} max={last} value={until} onChange={(e) => setUntil(e.target.value)} /></label>
      <textarea rows={2} maxLength={200} placeholder="Пояснение, необязательно" aria-label="Пояснение" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="dim">{problem || WAIT_HINT}</div>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <div className="row">
        <button className="btn main" disabled={!!problem || r.busy} onClick={send}>{t.wait ? 'Сохранить' : 'Отложить'}</button>
        <button className="btn" onClick={onBack}>Назад</button>
      </div>
    </>
  );
}

/** «Отложить», а у отложенной — «Продолжить» и «Изменить день». */
export function WaitButtons({ t, st, can, onDone, onOpen }: Props & { can: Can; onOpen: () => void }) {
  const r = useRun(() => void st.tasks.reload());
  if (!canWait(t, can)) return null;
  return (
    <>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <div className="sec">
        {t.wait && <button className="btn sm" disabled={r.busy} onClick={() => void r.run((k) => actions.resume(t, k), () => onDone('Заявка больше не ждёт'))}>Продолжить</button>}
        <button className="btn sm" disabled={r.busy} onClick={onOpen}>{t.wait ? 'Изменить день' : 'Отложить'}</button>
      </div>
    </>
  );
}
