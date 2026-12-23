import { outages } from '../../../api/outages';
import type { Task } from '../../../api/types';
import type { Can } from '../../../app/rights';
import { useLoad } from '../../../app/useLoad';
import type { TasksState } from '../useTasks';
import { useRun } from './useRun';

const until = (iso: string) => new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

// Обращение совпало с известным отключением: подтвердить связь одним нажатием или отправить на ремонт. Решает диспетчер.
export function OutageCheck({ t, st, can, onDone }: { t: Task; st: TasksState; can: Can; onDone: (text: string) => void }) {
  const id = t.outage!.id;
  const o = useLoad(() => outages.get(id), 0, can('outages.view')).data;
  const r = useRun(() => void st.tasks.reload());
  const waiting = t.outage!.link === 'check';
  const link = async () => {
    const [res] = await outages.link(id, [t.id]);
    if (!res?.linked) throw { code: res?.code ?? 'conflict', message: res?.message ?? 'Связать не получилось' };
  };
  return (
    <>
      <div className="note">
        {waiting ? (o?.overdue ? 'По адресу было отключение, его срок уже прошёл. Проверьте, дали ли ресурс.' : 'По адресу действует отключение. Проверьте, относится ли к нему обращение.') : 'Закрыто как отключение, ремонтом не считается.'}
        {o && <><br /><b>{o.reason}</b><br />Срок: {o.plannedEndAt ? until(o.plannedEndAt) : 'неизвестен'}</>}
      </div>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      {waiting && can('tasks.resolve') && <button className="btn main" disabled={r.busy} onClick={() => void r.run(link, () => onDone('Связано с отключением'))}>Подтвердить связь</button>}
      {can('tasks.assign') && <button className="btn" disabled={r.busy} onClick={() => void r.run(async (key) => { await outages.repair(t, key); }, () => onDone('Отправлена на ремонт'))}>На ремонт</button>}
    </>
  );
}
