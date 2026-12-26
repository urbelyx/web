import type { CSSProperties } from 'react';
import { KIND, type Absence, type AbsenceKind } from '../../api/staff';
import { dayTitle, dm, hm, lastDay, weekday, type Day, type View } from './days';
import { hours, type Bar, type Cell, type Row, type Shift } from './rows';

/** Короткая отметка для полосы в один-два дня. */
export const SHORT: Record<AbsenceKind, string> = { sick: 'Б', vacation: 'ОТ', business_trip: 'К', day_off: 'ОГ', other: 'ДР' };

/** Что нажали: смены дня, отсутствие или пустую клетку. */
export type Pick = { shifts: Shift[]; day: number } | { absence: Absence } | { personId: string; day: number; away?: boolean };
interface Props { rows: Row[]; days: Day[]; view: View; now: number; titles: Map<string, string>; showService: boolean; may: (personId: string) => boolean; onPick: (p: Pick) => void }

const times = (s: Shift) => `${hm(s.startsAt)}–${hm(s.endsAt)}`;
/** В день начала — смена целиком, на следующий — только «до». */
const part = (s: Shift, d: Day) => (Date.parse(s.startsAt) >= d.at ? times(s) : Date.parse(s.endsAt) > d.end ? 'весь день' : `до ${hm(s.endsAt)}`);
const at = (col: number, row: number, to = col): CSSProperties => ({ gridColumn: `${col + 2} / ${to + 3}`, gridRow: row });

function ShiftMark({ c, i, p, name }: { c: Cell; i: number; p: Props; name: string }) {
  const { view, showService, onPick } = p;
  const tip = c.shifts.map((s) => `${times(s)}, ${s.serviceTitle}`).join('; ') + (c.lost ? '. В это время сотрудник отсутствует' : '');
  // Прошедшему дню замена уже не нужна: красным только то, что ещё можно исправить.
  const past = c.day.end <= p.now;
  const cls = `cs ${c.lost ? (past ? 'was' : 'lost') : ''}`;
  if (view === 'month') return (
    <button className={cls} style={at(i, 1)} title={tip} aria-label={`${name}, ${dm(c.day.at)}: смена ${tip}`} onClick={() => onPick({ shifts: c.shifts, day: c.day.at })}>{c.lost && c.minutes === 0 && !past ? '!' : hours(c.minutes)}</button>
  );
  return (
    <div className="cstack" style={at(i, 1)}>
      {c.shifts.map((s) => <button key={s.id} className={cls} title={tip} aria-label={`${name}, ${dm(c.day.at)}: смена ${times(s)}, ${s.serviceTitle}`} onClick={() => onPick({ shifts: [s], day: c.day.at })}>
        {part(s, c.day)}{showService && <small>{s.serviceTitle}</small>}</button>)}
    </div>
  );
}

function AwayBar({ b, top, view, name, onPick }: { b: Bar; top: number; view: View; name: string; onPick: Props['onPick'] }) {
  const text = `${KIND[b.a.kind]} по ${dm(lastDay(b.a.endsAt))}`;
  const short = view === 'month' && b.to - b.from < 2;
  return (
    <button className={`cb ${b.a.kind === 'sick' ? 'sick' : ''} ${short ? 'short' : ''}`} style={at(b.from, top + b.lane, b.to)} title={text} aria-label={`${name}: ${text}`} onClick={() => onPick({ absence: b.a })}>
      {short ? SHORT[b.a.kind] : KIND[b.a.kind]}
    </button>
  );
}

function PersonRow({ r, p }: { r: Row; p: Props }) {
  // Смена и отсутствие в один день: полоса уходит строкой ниже, чтобы было видно и то и другое.
  const top = r.bars.some((b) => r.cells.slice(b.from, b.to + 1).some((c) => c.shifts.length)) ? 2 : 1;
  const lanes = Math.max(1, ...r.bars.map((b) => top + b.lane));
  const edit = p.may(r.id);
  const where = r.services.map((s) => p.titles.get(s)).filter(Boolean).join(', ');
  return (
    <div className="cr" role="row" aria-label={r.name}>
      <div className="cn" role="rowheader" style={{ gridRow: `1 / ${lanes + 1}` }}><b title={r.name}>{r.name}</b>{p.showService && where && <small title={where}>{where}</small>}</div>
      {p.days.map((d, i) => {
        const cls = `cd ${d.weekend ? 'we' : ''} ${d.at <= p.now && d.end > p.now ? 'today' : ''}`;
        const style = { gridColumn: i + 2, gridRow: `1 / ${lanes + 1}` };
        // С клавиатуры то же самое делает кнопка «Добавить»: сотни пустых клеток в обход по Tab не ставим.
        return edit ? <button key={d.at} className={cls} style={style} tabIndex={-1} title={`Добавить: ${dayTitle(d.at)}`} aria-label={`Добавить: ${r.name}, ${dm(d.at)}`} onClick={() => p.onPick({ personId: r.id, day: d.at })} />
          : <span key={d.at} className={cls} style={style} />;
      })}
      {r.cells.map((c, i) => c.shifts.length > 0 && <ShiftMark key={c.day.at} c={c} i={i} p={p} name={r.name} />)}
      {r.bars.map((b) => <AwayBar key={b.a.id} b={b} top={top} view={p.view} name={r.name} onPick={p.onPick} />)}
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
        <div className="ch" role="columnheader">Часы по графику</div>
      </div>
      {p.rows.map((r) => <PersonRow key={r.id} r={r} p={p} />)}
    </div>
  );
}
