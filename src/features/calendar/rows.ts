import type { Absence } from '../../api/staff';
import type { DutyShift, Person, Service } from '../../api/types';
import type { Day } from './days';

export type Shift = DutyShift & { serviceTitle: string };
export interface Data { services: Service[]; people: Person[]; shifts: Shift[]; away: Absence[] }

type Span = [number, number];
const span = (x: { startsAt: string; endsAt: string }): Span => [Date.parse(x.startsAt), Date.parse(x.endsAt)];
export const overlaps = (x: { startsAt: string; endsAt: string }, d: { at: number; end: number }) => Date.parse(x.startsAt) < d.end && Date.parse(x.endsAt) > d.at;

/** Общее время без повторов: пересекающиеся и одинаковые смены складываются один раз. */
function union(list: Span[]): Span[] {
  const out: Span[] = [];
  for (const [a, b] of [...list].sort((x, y) => x[0] - y[0])) {
    const last = out.at(-1);
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

function minus(list: Span[], cut: Span[]): Span[] {
  const without = ([a, b]: Span, [c, d]: Span): Span[] => {
    if (d <= a || c >= b) return [[a, b]];
    const parts: Span[] = [[a, c], [d, b]];
    return parts.filter(([x, y]) => y > x);
  };
  return cut.reduce((left, c) => left.flatMap((s) => without(s, c)), list);
}

const total = (list: Span[]) => list.reduce((s, [a, b]) => s + (b - a), 0) / 60_000;
const inside = (list: Span[], d: Day): Span[] => list.map(([a, b]): Span => [Math.max(a, d.at), Math.min(b, d.end)]).filter(([a, b]) => b > a);

export interface Cell { day: Day; shifts: Shift[]; minutes: number; away: Absence[]; /** Смена стоит, а человек в это время отсутствует. */ lost: boolean }
export interface Bar { a: Absence; from: number; to: number; lane: number }
export interface Row { id: string; name: string; services: string[]; cells: Cell[]; bars: Bar[]; minutes: number; awayDays: number; planned: boolean }

/** Полосы отсутствий. Пересекающиеся встают друг под другом, чтобы ни одна не спряталась. */
function barsOf(away: Absence[], days: Day[]): Bar[] {
  const ends: number[] = [];
  return [...away].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)).flatMap((a) => {
    const from = days.findIndex((d) => overlaps(a, d));
    if (from < 0) return [];
    const to = days.findLastIndex((d) => overlaps(a, d));
    const free = ends.findIndex((e) => e < from);
    const lane = free < 0 ? ends.length : free;
    ends[lane] = to;
    return [{ a, from, to, lane }];
  });
}

export function rowOf(p: { id: string; name: string; services: string[] }, data: Pick<Data, 'shifts' | 'away'>, days: Day[]): Row {
  const shifts = data.shifts.filter((s) => s.personId === p.id);
  const away = data.away.filter((a) => a.personId === p.id);
  const off = union(away.map(span));
  const all = union(shifts.map(span));
  const present = minus(all, off);
  const cells = days.map((day): Cell => {
    const minutes = total(inside(present, day));
    return { day, minutes, shifts: shifts.filter((s) => overlaps(s, day)), away: away.filter((a) => overlaps(a, day)), lost: total(inside(all, day)) > minutes };
  });
  return { ...p, cells, bars: barsOf(away, days), planned: cells.some((c) => c.shifts.length > 0),
    // Итог — сумма того, что видно в клетках: его можно проверить глазами.
    minutes: cells.reduce((s, c) => s + c.minutes, 0), awayDays: cells.filter((c) => c.away.length > 0).length };
}

/** Кого показать: работающих и тех, у кого в этом периоде что-то было, даже если вход им уже закрыли. */
export function rowsOf(data: Data, days: Day[], serviceId: string, me: { userId: string; name: string }): Row[] {
  const order = new Map(data.services.map((s, i) => [s.id, i]));
  const busy = new Set([...data.shifts, ...data.away].map((x) => x.personId));
  const known = new Map(data.people.filter((p) => p.active || busy.has(p.id)).map((p) => [p.id, { id: p.id, name: p.name, services: p.memberships.map((m) => m.serviceId).filter((s) => order.has(s)) }]));
  // Без права смотреть сотрудников имена известны только из отсутствий и своё.
  for (const a of data.away) if (!known.has(a.personId)) known.set(a.personId, { id: a.personId, name: a.personName, services: [] });
  if (!known.has(me.userId) && busy.has(me.userId)) known.set(me.userId, { id: me.userId, name: me.name, services: [] });
  const first = (p: { services: string[] }) => Math.min(...p.services.map((s) => order.get(s)!), order.size);
  return [...known.values()]
    .filter((p) => (serviceId ? p.services.includes(serviceId) || data.shifts.some((s) => s.serviceId === serviceId && s.personId === p.id) : p.services.length > 0 || busy.has(p.id)))
    .sort((a, b) => (serviceId ? 0 : first(a) - first(b)) || a.name.localeCompare(b.name, 'ru'))
    .map((p) => rowOf(p, data, days));
}

/** Дни, начиная с сегодняшнего, когда в службе весь день никого на смене. Отсутствующий и отключённый дежурными не считаются, как и в ядре. */
export function emptyDays(rows: Row[], serviceId: string, data: Pick<Data, 'shifts' | 'away' | 'people'>, days: Day[], today: number): Day[] {
  const off = new Set(data.people.filter((p) => !p.active).map((p) => p.id));
  const own = { shifts: data.shifts.filter((s) => s.serviceId === serviceId && !off.has(s.personId)), away: data.away };
  const only = rows.map((r) => rowOf(r, own, days));
  return days.filter((d, i) => d.end > today && only.every((r) => r.cells[i]!.minutes === 0));
}

/** «12», «7,5», «7:20» — часы без лишних знаков. */
export function hours(minutes: number): string {
  const m = Math.round(minutes);
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest === 0 ? String(h) : rest === 30 ? `${h},5` : `${h}:${String(rest).padStart(2, '0')}`;
}
