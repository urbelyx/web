import { useState } from 'react';
import { houseNow } from '../../api/houseNow';
import { useLoad } from '../../app/useLoad';
import { flat, when } from '../tasks/format';
import { emptyText, others, outageText, ownerText, progress, todayText, type Line } from './now';

/** Сразу видно немного; в новой заявке меньше: под блоком человек набирает, что случилось. */
const SHOWN = { card: 4, form: 3 };

function Item({ t, first, now, onOpen }: { t: Line; first: boolean; now: number; onOpen: (id: string) => void }) {
  const place = [flat(t.premise), t.entrance ? `подъезд ${t.entrance}` : ''].filter(Boolean).join(', ');
  return (
    <li>
      {t.sameFlat && first && <span className="same">Из этой же квартиры</span>}
      <div>{t.emergency && <span className="badge b-emg">{t.emergencyConfirmed ? 'Авария' : 'Возможная авария'}</span>}
        {t.visible ? <button className="lnk" onClick={() => onOpen(t.id)}>{t.title}</button> : <b>{t.title}</b>}{place && `, ${place}`}</div>
      <small>{t.serviceName}{!t.startedAt && t.status !== 'done' && `, ${when(t.receivedAt, now)}`} · {t.away && <><b className="t-late">сейчас отсутствует</b>, </>}<span className={t.emergency && !t.assigned ? 't-late' : ''}>{progress(t, now)}</span></small>
    </li>
  );
}

interface Props {
  houseId: string; premise: string | null | undefined; onOpen: (id: string) => void;
  /** Открытая сейчас заявка: в «других» её нет. */
  taskId?: string;
  /** В новой заявке ещё не видно, чей дом; в карточке об этом есть своя строка. */
  owner?: boolean;
}

/** Всё, что сейчас происходит в доме, рядом с заявкой. Только показ: ничего не объединяет и на вызовы не влияет. */
export function HouseNow({ houseId, premise, onOpen, taskId, owner = false }: Props) {
  const data = useLoad(() => houseNow(houseId), 20_000);
  const [full, setFull] = useState(false);
  const d = data.data;
  const now = data.at ?? 0;
  const again = <button className="lnk" onClick={() => void data.reload()}>Повторить</button>;
  if (!d) {
    return <section className="housenow" aria-label="По этому адресу"><h3>По этому адресу</h3>
      {data.error != null ? <p className="t-late" role="alert">Не удалось узнать, что происходит в доме. {again}</p> : <p className="dim">Загружаем…</p>}</section>;
  }
  const { list, total } = others(d, premise, taskId);
  const whose = owner ? ownerText(d.owner) : '';
  const shown = owner ? SHOWN.form : SHOWN.card;
  const today = todayText(d);
  return (
    <section className="housenow" aria-label="По этому адресу">
      <h3>По этому адресу</h3>
      {data.error != null && <p className="t-late" role="alert">Сведения на {when(new Date(now).toISOString(), now)}, обновить не удалось. {again}</p>}
      {whose && <p className="gap">{whose}</p>}
      {d.outages?.map((o) => <p key={o.id} className={o.state === 'active' ? 'off' : ''}>{outageText(o, now)}</p>)}
      {list.length > 0 && <ul>{(full ? list : list.slice(0, shown)).map((t, i) => <Item key={t.id} t={t} first={i === 0} now={now} onOpen={onOpen} />)}</ul>}
      {list.length > shown && <button className="lnk" aria-expanded={full} onClick={() => setFull(!full)}>{full ? 'Свернуть' : `Показать все ${list.length}`}</button>}
      {total > list.length && <p className="dim">Всего открытых заявок в доме {total}, здесь первые {list.length}.</p>}
      {!list.length && <p className="dim">{emptyText(d)}</p>}
      {list.length > 0 && !d.complete && <p className="dim">Заявки остальных служб вам не видны.</p>}
      {today && <p className="dim">{today}</p>}
    </section>
  );
}
