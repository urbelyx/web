import { useState } from 'react';
import { errorText } from '../../api/errors';
import { handovers, type Handover } from '../../api/handovers';
import { useLoad } from '../../app/useLoad';
import { useSettled } from '../../ui/useSettled';
import { Toast, useToast } from '../../ui/Toast';
import { duration, flat, when } from '../tasks/format';
import { Decide } from './Decide';
import { answerLeft, causeText, resultText, STATE } from './text';

function Due({ h, now }: { h: Handover; now: number }) {
  const left = h.state === 'waiting' ? answerLeft(h, now) : null;
  if (left === null) return null;
  return <small className={left < 10 ? 't-late' : 'dim'}>{left ? `на ответ ${duration(left)}` : 'время вышло'}</small>;
}

function Row({ h, now, onDone, onStale }: { h: Handover; now: number; onDone: (x: string) => void; onStale: () => void }) {
  const [text, cls] = STATE[h.state];
  const t = h.task;
  const cause = causeText(h);
  return (
    <tr className={t.emergency ? 'emg' : ''}>
      <td><b>№{t.number} · {t.address.text}{t.address.premise ? `, ${flat(t.address.premise)}` : ''}</b>
        <small>{t.title}{t.emergency && <span className="t-late"> · возможная авария</span>}</small>
        {t.description && t.description !== t.title && <small className="said">{t.description}</small>}</td>
      <td><b className="wt">{h.fromServiceName} → {h.toServiceName}</b>
        <small>{h.reason}</small><small className="dim">{h.requestedByName ?? 'сотрудник'}, {when(h.requestedAt, now)}</small></td>
      <td><span className={`badge ${cls}`}>{text}</span><Due h={h} now={now} />
        {cause && <small>{cause}{h.answerReason ? `: ${h.answerReason}` : ''}</small>}
        {resultText(h) && <small>{resultText(h)}</small>}{h.decisionReason && <small>{h.decisionReason}</small>}
        <Decide key={h.state} h={h} onDone={onDone} onStale={onStale} /></td>
    </tr>
  );
}

function Table({ items, now, empty, onDone, onStale }: { items: Handover[] | null; now: number; empty: string; onDone: (x: string) => void; onStale: () => void }) {
  return (
    <table aria-label="Передачи между службами" className="hands">
      <thead><tr><th>Заявка</th><th>Кто кому и почему</th><th style={{ width: 330 }}>Состояние</th></tr></thead>
      <tbody>
        {!items ? <tr><td colSpan={3}><div className="empty">Загрузка…</div></td></tr>
          : items.length ? items.map((h) => <Row key={h.id} h={h} now={now} onDone={onDone} onStale={onStale} />)
            : <tr><td colSpan={3}><div className="empty"><b>{empty}</b></div></td></tr>}
      </tbody>
    </table>
  );
}

// Завершённые: новые сверху, дальше — по кнопке.
function Past() {
  const [more, setMore] = useState<{ items: Handover[]; next: string | null } | null>(null);
  const [error, setError] = useState('');
  const first = useLoad(() => handovers.list(false));
  const items = first.data ? [...first.data.items, ...(more?.items ?? [])] : null;
  const next = more ? more.next : first.data?.nextCursor ?? null;
  const load = () => handovers.list(false, next!).then((x) => setMore({ items: [...(more?.items ?? []), ...x.items], next: x.nextCursor }), (e: unknown) => setError(errorText(e)));
  return <>
    {(first.error != null || error) && <p className="t-late pad0" role="alert">{error || errorText(first.error)}</p>}
    <Table items={items} now={first.at ?? 0} empty="Передач ещё не было" onDone={() => undefined} onStale={() => undefined} />
    {next && <div className="addrow"><button className="btn sm" onClick={() => void load()}>Показать ещё</button></div>}
  </>;
}

/** «Передачи»: заявки, которые одна служба просит принять другую. Диспетчер и директор видят все, начальник — своей службы. */
export function HandoversScreen({ onChanged }: { onChanged: () => void }) {
  const open = useLoad(() => handovers.list(true), 20_000);
  const [past, setPast] = useState(false);
  const toast = useToast();
  const refresh = () => { void open.reload(); onChanged(); };
  const c = open.data?.counts;
  const moving = useSettled(open.data ? `${past}` : '', (open.data?.items ?? []).map((h) => `${h.id}:${h.state}`).join('|'));
  return (
    <div className="body">
      <div className="content">
        <div className={moving ? 'mainc wide moving' : 'mainc wide'}>
          {open.error != null && <div className="err" role="alert"><span>{errorText(open.error)}</span><button className="btn sm" onClick={() => void open.reload()}>Повторить</button></div>}
          <div className="box">
            <div className="tabs" role="tablist">
              <button role="tab" aria-selected={!past} className={past ? '' : 'on'} onClick={() => setPast(false)}>Открытые<i className={c && c.incoming + c.disputes ? 'hot' : ''}>{open.data?.items.length ?? 0}</i></button>
              <button role="tab" aria-selected={past} className={past ? 'on' : ''} onClick={() => setPast(true)}>Завершённые</button>
            </div>
            {past ? <Past /> : <Table items={open.data?.items ?? null} now={open.at ?? 0} empty="Открытых передач нет" onStale={refresh} onDone={(x) => { toast.say(x); refresh(); }} />}
          </div>
        </div>
      </div>
      <Toast t={toast} onOpen={() => undefined} />
    </div>
  );
}
