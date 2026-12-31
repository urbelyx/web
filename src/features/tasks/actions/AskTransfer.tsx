import { useState } from 'react';
import { errorText } from '../../../api/errors';
import { handovers } from '../../../api/handovers';
import type { Task } from '../../../api/types';
import { useLoad } from '../../../app/useLoad';
import type { TasksState } from '../useTasks';
import { useRun } from './useRun';

/** Начальник или заместитель просит другую службу принять заявку. До согласия заявка, исполнитель и срок не меняются. */
export function AskTransfer({ t, st, onDone, onBack }: { t: Task; st: TasksState; onDone: (text: string) => void; onBack: () => void }) {
  const all = useLoad(handovers.services);
  const services = (all.data ?? []).filter((s) => s.id !== t.serviceId);
  const [svc, setSvc] = useState('');
  const [reason, setReason] = useState('');
  const r = useRun(() => void st.tasks.reload());
  const go = () => r.run(async (key) => {
    const h = await handovers.request(t.id, key, { serviceId: svc, reason: reason.trim(), expectedVersion: t.version });
    onDone(h.state === 'dispute' ? 'Просьба ушла диспетчеру: решит он' : `Просьба отправлена: ${h.toServiceName}`);
  }, () => undefined);
  return (
    <>
      <b>Какую службу попросить</b>
      {all.error != null && <div className="note" role="alert">{errorText(all.error)}</div>}
      <div className="opts" role="radiogroup" aria-label="Служба">
        {services.map((s) => <label key={s.id}><input type="radio" name="svc" checked={svc === s.id} onChange={() => setSvc(s.id)} /> {s.title}</label>)}
        {!all.data && !all.error && <span className="dim">Загружается…</span>}
      </div>
      <textarea rows={2} maxLength={500} placeholder="Почему это их работа" aria-label="Почему передать" value={reason} onChange={(e) => setReason(e.target.value)} />
      <div className="dim">Пока служба не согласилась, за заявку отвечаете вы. Срок не изменится.</div>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <div className="row">
        <button className="btn main" disabled={!svc || !reason.trim() || r.busy} onClick={() => void go()}>{!svc ? 'Выберите службу' : reason.trim() ? 'Попросить принять' : 'Напишите, почему'}</button>
        <button className="btn" onClick={onBack}>Назад</button>
      </div>
    </>
  );
}
