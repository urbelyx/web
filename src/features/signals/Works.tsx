import { useState } from 'react';
import type { Signal, SignalWork } from '../../api/signals';
import { plural, since, when } from '../tasks/format';
import { crews, services, type Crew } from './crews';

const SHOWN = 3;

function Line({ w, now }: { w: SignalWork; now: number }) {
  const state = w.status === 'in_progress' ? (w.startedAt ? `в работе ${since(w.startedAt, now)}` : 'в работе') : w.status === 'done' ? 'работа сдана' : 'работа не начата';
  // «В работе» о человеке, которого нет, успокаивает зря: говорим, что начато, но не что идёт.
  const left = w.status === 'in_progress' ? (w.startedAt ? `работа начата ${when(w.startedAt, now)}` : 'работа начата') : state;
  return (
    <li>
      <b>{w.assignee?.name ?? 'Исполнитель назначен'}</b>, {w.away
        ? <><b className="t-late">сейчас отсутствует</b>, {left}</>
        : <span className={w.status === 'assigned' ? 'gap' : ''}>{state}</span>}
      <small>№{w.taskNumber} · {w.serviceName}{w.lastActionAt ? ` · последнее действие ${when(w.lastActionAt, now)}` : ''}</small>
    </li>
  );
}

function Group({ c, now }: { c: Crew; now: number }) {
  const [full, setFull] = useState(false);
  const hidden = c.busy.length - SHOWN;
  const free = c.free.length;
  return (
    <li>
      {c.title && <span className="about">{c.title}</span>}
      {!c.busy.length && <><b className={c.main ? 't-late' : ''}>Никто не назначен</b><small>{services(c.free)}</small></>}
      {c.busy.length > 0 && <ul>{(full ? c.busy : c.busy.slice(0, SHOWN)).map((w) => <Line key={w.taskId} w={w} now={now} />)}</ul>}
      {hidden > 0 && <button className="lnk who" aria-expanded={full} onClick={() => setFull(!full)}>{full ? 'Скрыть' : `Ещё ${hidden}`}</button>}
      {c.busy.length > 0 && free > 0 && <small>Об этом же ещё {free} {plural(free, 'обращение', 'обращения', 'обращений')} без исполнителя</small>}
    </li>
  );
}

/** Кто делает работу. Принявший сигнал организует, а делает исполнитель — на карточке видны оба. */
export function Works({ s, now }: { s: Signal; now: number }) {
  const list = crews(s);
  if (!list.length) return null;
  return <div className="works"><span className="cap">Кто делает</span><ul aria-label="Кто делает">{list.map((c) => <Group key={c.key} c={c} now={now} />)}</ul></div>;
}
