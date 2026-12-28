import { useContext, useState } from 'react';
import { outages } from '../../../api/outages';
import type { Task } from '../../../api/types';
import type { Can } from '../../../app/rights';
import { useLoad } from '../../../app/useLoad';
import { LinkSkip, outdated, type Refusal } from '../../outages/LinkSkip';
import type { TasksState } from '../useTasks';
import { Heard, useRun, wasHeard } from './useRun';

const until = (iso: string) => new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

// Обращение совпало с известным отключением: подтвердить связь одним нажатием или отправить на ремонт. Решает диспетчер.
export function OutageCheck({ t, st, can, onDone }: { t: Task; st: TasksState; can: Can; onDone: (text: string) => void }) {
  const id = t.outage!.id;
  const o = useLoad(() => outages.get(id), 0, can('outages.view')).data;
  const r = useRun(() => void st.tasks.reload());
  const tell = useContext(Heard);
  const waiting = t.outage!.link === 'check';
  const [last, setSkip] = useState<Refusal | null>(null);
  const skip = last?.taskId === t.id ? last : null;
  const link = (note?: string) => r.run(async () => {
    const [res] = await outages.link(id, [t.id], { note, version: t.version });
    setSkip(res?.linked ? null : { ...(res ?? { taskId: t.id, linked: false }), version: t.version });
    if (wasHeard(res?.message)) tell?.(res!.message!);
    if (res?.linked) onDone('Связано с отключением');
    else void st.tasks.reload();
  }, () => undefined);
  return (
    <>
      <div className="note">
        {waiting ? (o?.overdue ? 'По адресу было отключение, его срок уже прошёл. Проверьте, дали ли ресурс.' : 'По адресу действует отключение. Проверьте, относится ли к нему обращение.') : 'Закрыто как отключение, ремонтом не считается.'}
        {o && <><br /><b>{o.reason}</b><br />Срок: {o.plannedEndAt ? until(o.plannedEndAt) : 'неизвестен'}</>}
      </div>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      {skip && <LinkSkip r={skip} t={t} busy={r.busy} onNote={(note) => void link(note)} />}
      {waiting && (!skip || outdated(skip, t)) && can.task('tasks.resolve', t) && <button className="btn main" disabled={r.busy} onClick={() => void link()}>Подтвердить связь</button>}
      {can.task('tasks.assign', t) && <button className="btn" disabled={r.busy} onClick={() => void r.run(async (key) => { await outages.repair(t, key); }, () => onDone('Отправлена на ремонт'))}>На ремонт</button>}
    </>
  );
}
