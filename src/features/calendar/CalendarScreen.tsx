import { useEffect, useMemo, useState } from 'react';
import { errorText } from '../../api/errors';
import type { Absence } from '../../api/staff';
import type { Me, Service } from '../../api/types';
import type { Can } from '../../app/rights';
import { useLoad } from '../../app/useLoad';
import { Toast, useToast } from '../../ui/Toast';
import { awayText, type Away } from '../away/away';
import { Handout } from '../away/Handout';
import { loadHeld } from '../away/load';
import { AddForm, managed, type Times } from './AddForm';
import { AwayCard, ShiftCard } from './Cards';
import { daysOf, rangeTitle, shift, startOf, type Day, type View } from './days';
import { Grid, WIDE, type Pick } from './Grid';
import { loadCalendar } from './load';
import { emptyDays, ownService, rowsOf, type Data, type Row } from './rows';

/** Чем грозит день без смен. Предупреждаем только там, где заявки получает дежурный. */
function Empty({ s, rows, data, days, now }: { s: Service | undefined; rows: Row[]; data: Data; days: Day[]; now: number }) {
  if (!s || (!s.isDefault && s.deliveryMode !== 'on_duty')) return null;
  const empty = emptyDays(rows, s.id, data, days, now);
  if (!empty.length) return null;
  const all = empty.length > 1 && empty.length === days.filter((d) => d.end > now).length;
  const when = all ? `с ${empty[0]!.n} по ${empty.at(-1)!.n}` : empty.map((d) => d.n).join(', ');
  return <p className="hint nobody" role="status">Весь день никого на смене: {when}. {s.isDefault ? 'Дежурного диспетчера в эти дни нет.' : 'Новые заявки этой службы будут ждать в «Нужен человек».'}</p>;
}

function Legend({ all, view }: { all: boolean; view: View }) {
  return <p className="clegend">{view === 'month' && <><span className="key"><i className="cs day">Д</i> день <i className="cs night">Н</i> ночь <i className="cs full">С</i> сутки</span><span>Точное время — по нажатию.</span></>}
    <span>Часы — по графику, без дней отсутствия.{!all && ' Видны смены только ваших служб.'}</span></p>;
}

interface SideProps { pick: Pick; data: Data; svc: string; can: Can; now: number; times: Times; onTimes: (t: Times) => void; onPick: (p: Pick | null) => void; done: (text: string) => void; away: (a: Pick2) => void; stale: () => void; give: ((a: Absence) => void) | null }
type Pick2 = { personId: string; kind?: Absence['kind']; startsAt: string; endsAt: string };

function Side({ pick, data, svc, can, now, times, onTimes, onPick, done, away, stale, give }: SideProps) {
  const may = (id: string) => { const p = data.people.find((x) => x.id === id); return !!p?.active && managed(can, p); };
  let body;
  if ('absence' in pick) {
    // После продления и правок другого человека показываем запись из свежего календаря.
    const a = data.away.find((x) => x.id === pick.absence.id) ?? pick.absence;
    body = <AwayCard a={a} now={now} edit={may(a.personId)} onStale={stale} onGive={give && (() => give(a))} onRemoved={() => done('Отметка убрана')}
      shifts={data.shifts.filter((s) => s.personId === a.personId && Date.parse(s.startsAt) < Date.parse(a.endsAt) && Date.parse(s.endsAt) > Date.parse(a.startsAt))}
      onMoved={(endsAt) => away({ ...a, endsAt })} />;
  } else if ('shifts' in pick) {
    const id = pick.shifts[0]!.personId;
    body = <ShiftCard shifts={pick.shifts} day={pick.day} away={data.away} name={data.people.find((p) => p.id === id)?.name ?? 'Смена'} gone={data.people.some((p) => p.id === id && !p.active)} may={(s) => can.in('duty.manage', s)}
      onAdd={may(id) ? (off) => onPick({ personId: id, day: pick.day, away: off }) : null} now={now} onRemoved={done} />;
  } else {
    body = <AddForm key={`${pick.personId}:${pick.day}:${pick.away}`} data={data} can={can} first={{ away: false, svc, ...pick }} times={times} onTimes={onTimes} onShift={done} onAway={away} onOpen={(absence) => onPick({ absence })} />;
  }
  return <><div className="shade open" onClick={() => onPick(null)} />
    <aside className="card open" aria-label="Запись календаря"><div className="in"><div className="no"><button className="lnk" onClick={() => onPick(null)}>Закрыть</button></div>{body}</div></aside></>;
}

/** Без права видеть сотрудников состав службы неизвестен: отбор спрятал бы и самого человека, и отсутствующих. */
const firstService = (list: Service[], me: Me, can: Can) => (can('people.view') ? ownService(list, me, can.org('duty.manage')) : '');

/** Период календаря: пересоздаётся при смене недели или месяца (key), загрузка начинается заново. */
function Period({ can, me, days, view, chosen, pick, onPick, setServices }: { can: Can; me: Me; days: Day[]; view: View; chosen: string | null; pick: Pick | null; onPick: (p: Pick | null) => void; setServices: (s: Service[]) => void }) {
  const load = useLoad(() => loadCalendar(days), 60_000);
  const toast = useToast();
  const [out, setOut] = useState<Away | null>(null);
  const [times, setTimes] = useState<Times>({ start: '08:00', end: '20:00' });
  const data = load.data;
  const now = load.at ?? 0;
  const svc = chosen ?? (data ? firstService(data.services, me, can) : '');
  const rows = useMemo(() => (data ? rowsOf(data, days, svc, me, now, view === 'month' ? WIDE : {}) : []), [data, days, svc, me, now, view]);
  useEffect(() => { if (data) setServices(data.services); }, [data, setServices]);
  const gives = can('tasks.assign') && can('people.view');
  const done = (text: string) => { toast.say(text); onPick(null); void load.reload(); };
  const whoIs = (a: Pick2): Away => ({ id: a.personId, name: data?.people.find((p) => p.id === a.personId)?.name ?? '', why: awayText(a.kind, a.endsAt) });
  // Человека нет сегодня, а заявки за ним остались — сразу предлагаем раздать. Не узнали — говорим прямо, а не молчим.
  async function away(a: Pick2) {
    const t = Date.now();
    done('Отсутствие отмечено');
    if (!gives || Date.parse(a.startsAt) > t || Date.parse(a.endsAt) <= t) return;
    try {
      if ((await loadHeld(a.personId)).some((x) => can.task('tasks.assign', x))) setOut(whoIs(a));
      else toast.say('Отсутствие отмечено. Открытых заявок за сотрудником нет');
    } catch { toast.say('Отсутствие отмечено. Заявки сотрудника не загрузились, посмотрите в «Заявках»'); }
  }
  const service = data?.services.find((s) => s.id === svc);
  const may = (id: string) => { const p = data?.people.find((x) => x.id === id); return !!p?.active && managed(can, p); };
  return <>
    {load.error != null && <div className="err" role="alert"><span>{errorText(load.error)}</span></div>}
    <div className="box">
      {!data && !load.error && <p className="dim pad">Загружаю…</p>}
      {data && <Empty s={service} rows={rows} data={data} days={days} now={now} />}
      {data && !rows.length && <p className="dim pad">Сотрудников нет. Добавьте их в разделе «Сотрудники».</p>}
      {data && rows.length > 0 && <Grid rows={rows} days={days} view={view} now={now} titles={new Map(data.services.map((s) => [s.id, s.title]))} showService={!svc} may={may} onPick={onPick} />}
      {data && <Legend all={can.org('services.view')} view={view} />}
    </div>
    {pick && data && <Side pick={pick} data={data} svc={svc} can={can} now={now} times={times} onTimes={setTimes} onPick={onPick} done={done} away={(a) => void away(a)} stale={() => { toast.say('Срок только что изменил другой сотрудник. Посмотрите новый и повторите'); void load.reload(); }} give={gives ? (a) => { onPick(null); setOut(whoIs(a)); } : null} />}
    {out && <Handout key={out.id} who={out} can={can} onClose={() => setOut(null)} onDone={(text, left) => { toast.say(text); if (!left) setOut(null); }} />}
    <Toast t={toast} onOpen={() => undefined} />
  </>;
}

/** «Календарь»: кто когда на смене и сколько часов, кто болеет и до какого дня. Видно с services.view, менять — с duty.manage. */
export function CalendarScreen({ can, me }: { can: Can; me: Me }) {
  const [view, setView] = useState<View>('month');
  const [from, setFrom] = useState(() => startOf('month', Date.now()));
  const [services, setServices] = useState<Service[]>([]);
  // null — человек ещё не выбирал, открыта своя служба.
  const [chosen, setChosen] = useState<string | null>(null);
  const svc = chosen ?? firstService(services, me, can);
  const [pick, setPick] = useState<Pick | null>(null);
  const days = useMemo(() => daysOf(view, from), [view, from]);
  const go = (t: number, v = view) => { setPick(null); setView(v); setFrom(startOf(v, t)); };
  const inside = (t: number) => days[0]!.at <= t && days.at(-1)!.end > t;
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') setPick(null); };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  return (
    <div className="body calview">
      <div className="top">
        <select className="sel" aria-label="Служба" value={svc} onChange={(e) => setChosen(e.target.value)}><option value="">Все службы</option>{services.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select>
        <div className="week seg" role="group" aria-label="Период">{(['month', 'week'] as const).map((v) => <button key={v} className={`btn sm ${view === v ? 'on' : ''}`} aria-pressed={view === v} onClick={() => go(inside(Date.now()) ? Date.now() : from, v)}>{v === 'month' ? 'Месяц' : 'Неделя'}</button>)}</div>
        <div className="week"><button className="btn sm" aria-label="Раньше" onClick={() => go(shift(view, from, -1))}>←</button><h1 className="ctitle">{rangeTitle(view, days)}</h1><button className="btn sm" aria-label="Позже" onClick={() => go(shift(view, from, 1))}>→</button>
          <button className="btn sm" onClick={() => go(Date.now())}>Сегодня</button></div>
        {can('duty.manage') && <div className="r"><button className="btn sm main" onClick={() => setPick({ personId: '', day: Math.max(days[0]!.at, inside(Date.now()) ? Date.now() : 0) })}>Добавить</button></div>}
      </div>
      <div className="content"><div className="mainc">
        <Period key={`${view}:${from}`} can={can} me={me} days={days} view={view} chosen={chosen} pick={pick} onPick={setPick} setServices={setServices} />
      </div></div>
    </div>
  );
}
