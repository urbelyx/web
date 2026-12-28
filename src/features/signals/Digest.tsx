import { errorText } from '../../api/errors';
import { signals, type DigestItem } from '../../api/signals';
import { useLoad } from '../../app/useLoad';
import { duration, when } from '../tasks/format';

function Part({ title, total, items, since, now, onOpen }: { title: string; total: number; items: DigestItem[]; since: string; now: number; onOpen: (id: string) => void }) {
  return (
    <section className="part" aria-label={title}>
      <p className="found">{title}: {total}{total > items.length ? `, показаны первые ${items.length}` : ''}</p>
      {items.length > 0 && (
        <table>
          <thead><tr><th>Заявка</th><th style={{ width: 240 }}>Ответственный</th><th style={{ width: 150 }}>{since}</th><th style={{ width: 120 }}>Ждёт</th></tr></thead>
          <tbody>{items.map((x) => (
            <tr key={`${x.taskId}:${x.since}`} onClick={() => onOpen(x.taskId)}>
              <td><button className="lnk open">{x.title}</button><small>№{x.number} · {x.serviceName}</small></td>
              <td>{x.responsible.map((p) => p.name).join(', ') || <span className="gap">не назначен</span>}</td>
              <td>{when(x.since, now)}</td>
              <td className="t-late">{duration(x.waitingMinutes)}</td>
            </tr>))}</tbody>
        </table>)}
    </section>
  );
}

/** Сводка директора на сейчас. На телефон она приходит раз в сутки, время — в «Возможностях». */
export function Digest({ onOpen }: { onOpen: (id: string) => void }) {
  const data = useLoad(signals.digest, 60_000);
  const d = data.data;
  if (!d) return data.error != null ? <div className="err" role="alert"><span>{errorText(data.error)}</span><button className="btn sm" onClick={() => void data.reload()}>Повторить</button></div> : <div className="empty">Загрузка…</div>;
  const now = Date.parse(d.at);
  return <>
    <Part title="Сигналы, которые никто не принял" total={d.unansweredTotal} items={d.unanswered} since="Сигнал с" now={now} onOpen={onOpen} />
    <Part title="Просрочены" total={d.overdueTotal} items={d.overdue} since="Срок был" now={now} onOpen={onOpen} />
    <Part title="Долго ждут приёмки" total={d.reviewsTotal} items={d.reviews} since="Сдана" now={now} onOpen={onOpen} />
  </>;
}
