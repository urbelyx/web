import type { Task } from '../../../api/types';
import { STATUS } from '../model';
import type { TasksState } from '../useTasks';

/** Другие заявки из того же обращения. Открыть можно ту, что человеку видна; об остальных — только номер, работа и служба. */
export function Linked({ t, st, onOpen }: { t: Task; st: TasksState; onOpen: (id: string) => void }) {
  if (!t.linked?.length) return null;
  return (
    <section className="housenow" aria-label="Из того же обращения">
      <h3>Из того же обращения</h3>
      <ul>
        {t.linked.map((x) => {
          const name = `№${x.number} ${x.title}`;
          return <li key={x.id}>
            <div>{st.all.some((y) => y.id === x.id) ? <button className="lnk" onClick={() => onOpen(x.id)}>{name}</button> : <b>{name}</b>}</div>
            <small>{x.serviceName} · {STATUS[x.status][0]}{x.first && ', переписка с жителем здесь'}</small>
          </li>;
        })}
      </ul>
    </section>
  );
}
