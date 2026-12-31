import type { CSSProperties } from 'react';
import { kindWord, type Absence } from '../../api/staff';
import { dayTitle, dm, hm, lastDay, weekday, type Day, type View } from './days';
import { hours, kindOf, type Bar, type Cell, type Kind, type Row, type Shift, type Wide } from './rows';

const WORD: Record<Kind, string> = { day: 'День', night: 'Ночь', full: 'Сутки' };
/** Месяц: сколько дней занимает слово на полосе. В неделе день широкий, слово помещается в один. */
export const WIDE: Wide = { sick: 3, business_trip: 3, vacation: 2, day_off: 2, other: 2 };

/** Что нажали: смены дня, отсутствие или пустую клетку. */
export type Pick = { shifts: Shift[]; day: number } | { absence: Absence } | { personId: string; day: number; away?: boolean };
interface Props { rows: Row[]; days: Day[]; view: View; now: number; titles: Map<string, string>; showService: boolean; may: (personId: string) => boolean; onPick: (p: Pick) => void }

const times = (s: Shift) => `${hm(s.startsAt)}–${hm(s.endsAt)}`;
const at = (col: number, row: number, to = col): CSSProperties => ({ gridColumn: `${col + 2} / ${to + 3}`, gridRow: row });

/** Одна смена — одна отметка в день начала. */
function ShiftMark({ s, r, day, p, tail }: { s: Shift; r: Row; day: number; p: Props; tail?: boolean }) {
  const kind = kindOf(s);
  const gap = r.gaps.get(s.id) ?? 0;
  // Прошедшей смене замена уже не нужна: красным только то, что ещё можно исправить.
  const need = gap > p.now;
  const tip = `${WORD[kind].toLowerCase()}, ${times(s)}, ${s.serviceTitle}${need ? ', нужна замена' : gap ? ', сотрудник отсутствовал' : ''}${tail ? `, началась ${dm(s.startsAt)}` : ''}`;
  const until = hm(s.endsAt);
  return (
    <button className={`cs ${kind} ${tail ? 'tail' : ''} ${need ? 'lost' : gap ? 'was' : ''}`} title={tip} aria-label={`${r.name}, ${dm(day)}: смена ${tip}`} onClick={() => p.onPick({ shifts: [s], day })}>
      {tail ? `до ${p.view === 'month' ? until.replace(/^0/, '').replace(':00', '') : until}` : <><span className="w">{WORD[kind]}</span>{p.view === 'month' ? <span className="l">{WORD[kind][0]}</span> : <small>{times(s)}</small>}</>}
      {p.view === 'week' && p.showService && <small>{s.serviceTitle}</small>}
      {p.view === 'week' && need && <small>нужна замена</small>}
    </button>
  );
}

function AwayBar({ b, top, name, onPick }: { b: Bar; top: number; name: string; onPick: Props['onPick'] }) {
  const word = kindWord(b.away.kind);
  const text = `${word} по ${dm(lastDay(b.away.endsAt))}`;
  const n = b.b - b.a + 1;
  // Закрашены только дни отсутствия, слово короткой полосы выходит за край.
  return (
    <button className={`cb ${b.away.kind === 'sick' ? 'sick' : ''}`} style={at(b.a, top + b.lane, b.b)} title={text} aria-label={`${name}: ${text}`} onClick={() => onPick({ absence: b.away })}>
      <i style={{ left: `${((b.from - b.a) / n) * 100}%`, width: `${((b.to - b.from + 1) / n) * 100}%` }} /><span className={b.from > b.a ? 'end' : b.to < b.b ? 'start' : ''}>{word}</span>
    </button>
  );
}

/** Дни, на которые нужен другой человек, — словами под именем: в узкую клетку месяца это не помещается. */
function Need({ r, p }: { r: Row; p: Props }) {
  const list = r.cells.flatMap((c, i) => [...c.starts, ...(i ? [] : c.tails)].filter((s) => (r.gaps.get(s.id) ?? 0) > p.now).map((s) => ({ s, day: c.day })));
  if (!list.length) return null;
  const nums = [...new Set(list.map((x) => x.day.n))];
  return <button className="need" title={`Нужна замена: ${nums.join(', ')}`} onClick={() => p.onPick({ shifts: [list[0]!.s], day: list[0]!.day.at })}>Нужна замена: {nums.slice(0, 3).join(', ')}{nums.length > 3 && ` и ещё ${nums.length - 3}`}</button>;
}

function PersonRow({ r, p }: { r: Row; p: Props }) {
  // Смена и отсутствие в один день: полоса уходит строкой ниже, чтобы было видно и то и другое.
  const top = r.bars.some((b) => r.cells.slice(b.a, b.b + 1).some((c) => c.starts.length + c.tails.length)) ? 2 : 1;
  const lanes = Math.max(1, ...r.bars.map((b) => top + b.lane));
  const edit = p.may(r.id);
  // Хвост вчерашней смены: в неделе всегда, в месяце — у начала месяца и сегодня, пока смена идёт. Для остальных дней он в подсказке.
  const tails = (c: Cell, i: number) => (p.view === 'week' || i === 0 ? c.tails : c.day.at <= p.now && c.day.end > p.now ? c.tails.filter((s) => Date.parse(s.endsAt) > p.now) : []);
  const still = (c: Cell) => c.tails.map((s) => `На смене до ${hm(s.endsAt)}, с ${dm(s.startsAt)}. `).join('');
  const where = r.services.map((s) => p.titles.get(s)).filter(Boolean).join(', ').replaceAll('№ ', '№\u00a0');
  return (
    <div className="cr" role="row" aria-label={r.name}>
      <div className="cn" role="rowheader" style={{ gridRow: `1 / ${lanes + 1}` }}><b title={r.name}>{r.name}</b>{r.gone !== undefined && <small>отключён</small>}{p.showService && where && <small title={where}>{where}</small>}<Need r={r} p={p} /></div>
      {p.days.map((d, i) => {
        const cls = `cd ${d.weekend ? 'we' : ''} ${d.at <= p.now && d.end > p.now ? 'today' : ''}`;
        const style = { gridColumn: i + 2, gridRow: `1 / ${lanes + 1}` };
        // С клавиатуры то же самое делает кнопка «Добавить»: сотни пустых клеток в обход по Tab не ставим.
        return edit ? <button key={d.at} className={cls} style={style} tabIndex={-1} title={`${still(r.cells[i]!)}Добавить: ${dayTitle(d.at)}`} aria-label={`Добавить: ${r.name}, ${dm(d.at)}`} onClick={() => p.onPick({ personId: r.id, day: d.at })} />
          : <span key={d.at} className={cls} style={style} title={still(r.cells[i]!) || undefined} />;
      })}
      {r.cells.map((c, i) => { const t = tails(c, i); return t.length + c.starts.length > 0 && <div key={c.day.at} className="cstack" style={at(i, 1)}>
        {t.map((s) => <ShiftMark key={s.id} s={s} r={r} day={c.day.at} p={p} tail />)}{c.starts.map((s) => <ShiftMark key={s.id} s={s} r={r} day={c.day.at} p={p} />)}</div>; })}
      {r.bars.map((b) => <AwayBar key={b.away.id} b={b} top={top} name={r.name} onPick={p.onPick} />)}
      <div className="ch" style={{ gridColumn: p.days.length + 2, gridRow: `1 / ${lanes + 1}` }}>
        {r.planned ? <b>{hours(r.minutes)} ч</b> : <span className="dim" title="Смены этому сотруднику не ставили">нет смен</span>}
        {r.awayDays > 0 && <small title="Дни отпуска, больничного и других отсутствий">отсутствие {r.awayDays} дн.</small>}
      </div>
    </div>
  );
}

/** Сотрудники строками, дни столбцами, справа часы по графику. */
export function Grid(p: Props) {
  return (
    <div className={`cgrid by-${p.view}`} role="table" aria-label="Календарь" style={{ '--n': p.days.length } as CSSProperties}>
      <div className="cr head" role="row">
        <div className="cn" role="columnheader">Сотрудник</div>
        {p.days.map((d) => <div key={d.at} role="columnheader" className={`cd ${d.weekend ? 'we' : ''} ${d.at <= p.now && d.end > p.now ? 'today' : ''}`}><b>{d.n}</b>{weekday(d.at)}</div>)}
        <div className="ch" role="columnheader" title="Без дней отсутствия. Сколько человек отработал на самом деле, программа не знает">Часы по графику</div>
      </div>
      {p.rows.map((r) => <PersonRow key={r.id} r={r} p={p} />)}
    </div>
  );
}
