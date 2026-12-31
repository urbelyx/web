import type { Absence, AbsenceKind } from '../../api/staff';
import type { DutyShift, Me, Person, Service } from '../../api/types';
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

export interface Cell { day: Day; /** Смены, начавшиеся в этот день. */ starts: Shift[]; /** Начались раньше и ещё идут. */ tails: Shift[]; minutes: number; away: Absence[] }
/** from–to — дни отсутствия, a–b — сколько столбцов занимает вместе с подписью. */
export interface Bar { away: Absence; from: number; to: number; a: number; b: number; lane: number }
/** Сколько столбцов нужно подписи, чтобы прочитать её целиком. */
export type Wide = Partial<Record<AbsenceKind, number>>;
export type Kind = 'day' | 'night' | 'full';
/** Сутки — от 20 часов. Ночная — половина времени и больше приходится на 22:00–06:00, остальное дневная. */
export function kindOf(s: { startsAt: string; endsAt: string }): Kind {
  const [a, b] = span(s);
  if (b - a >= 20 * 3_600_000) return 'full';
  const d = new Date(a);
  const nights = [-1, 0, 1].map((i): Span => [new Date(d.getFullYear(), d.getMonth(), d.getDate() + i, 22).getTime(), new Date(d.getFullYear(), d.getMonth(), d.getDate() + i + 1, 6).getTime()]);
  return total(nights.map(([x, y]): Span => [Math.max(a, x), Math.min(b, y)]).filter(([x, y]) => y > x)) * 2 >= total([[a, b]]) ? 'night' : 'day';
}

/** До какого времени смена остаётся без человека: он в это время отсутствует. 0 — отсутствия нет. */
export const gapEnd = (s: Shift, away: Absence[]) => Math.max(0, ...away.filter((a) => a.personId === s.personId && Date.parse(a.startsAt) < Date.parse(s.endsAt) && Date.parse(a.endsAt) > Date.parse(s.startsAt)).map((a) => Math.min(Date.parse(a.endsAt), Date.parse(s.endsAt))));

/** Какую службу открыть сразу: свою, а из нескольких — где человек начальник или мастер.
 * Своей нет — все. Все и у того, кто ведёт график всей организации (кадровик) и ни одной службой не руководит. */
export function ownService(services: Service[], me: Pick<Me, 'memberships'>, keepsAll = false): string {
  const mine = services.flatMap((s) => { const m = me.memberships?.find((x) => x.serviceId === s.id); return m ? [{ id: s.id, leads: m.position === 'chief' || m.position === 'master' }] : []; });
  return (mine.find((s) => s.leads) ?? (keepsAll ? undefined : mine[0]))?.id ?? '';
}

export interface Row { id: string; name: string; services: string[]; gone?: number; cells: Cell[]; bars: Bar[]; minutes: number; awayDays: number; planned: boolean; /** Смены, на которые не хватает человека: номер → до какого времени. */ gaps: Map<string, number> }

/** Полосы отсутствий. Пересекающиеся встают друг под другом, чтобы ни одна не спряталась. Короткой полосе даём место под слово целиком. */
function barsOf(away: Absence[], days: Day[], wide: Wide): Bar[] {
  const ends: number[] = [];
  return [...away].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)).flatMap((a) => {
    const from = days.findIndex((d) => overlaps(a, d));
    if (from < 0) return [];
    const to = days.findLastIndex((d) => overlaps(a, d));
    const b = Math.min(days.length - 1, Math.max(to, from + (wide[a.kind ?? 'sick'] ?? 1) - 1));
    const start = Math.min(from, Math.max(0, b - (wide[a.kind ?? 'sick'] ?? 1) + 1));
    const free = ends.findIndex((e) => e < start);
    const lane = free < 0 ? ends.length : free;
    ends[lane] = b;
    return [{ away: a, from, to, a: start, b, lane }];
  });
}

/** Смена остаётся без человека: он отсутствует или уже отключён (gone — с какого времени). */
const without = (s: Shift, away: Absence[], gone?: number) => (gone !== undefined && Date.parse(s.endsAt) > gone ? Date.parse(s.endsAt) : gapEnd(s, away));

/** gone — сотрудник отключён: смены после этого времени за ним не считаются, ядро его дежурным тоже не признаёт. */
export function rowOf(p: { id: string; name: string; services: string[]; gone?: number }, data: Pick<Data, 'shifts' | 'away'>, days: Day[], wide: Wide = {}): Row {
  const shifts = data.shifts.filter((s) => s.personId === p.id);
  const away = data.away.filter((a) => a.personId === p.id);
  const off = union([...away.map(span), ...(p.gone === undefined ? [] : [[p.gone, Infinity] as Span])]);
  const all = union(shifts.map(span));
  const present = minus(all, off);
  const cells = days.map((day): Cell => {
    const on = shifts.filter((s) => overlaps(s, day)).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
    const began = (s: Shift) => Date.parse(s.startsAt) >= day.at;
    return { day, minutes: total(inside(present, day)), starts: on.filter(began), tails: on.filter((s) => !began(s)), away: away.filter((a) => overlaps(a, day)) };
  });
  return { ...p, cells, bars: barsOf(away, days, wide), planned: cells.some((c) => c.starts.length + c.tails.length > 0),
    gaps: new Map(shifts.map((s): [string, number] => [s.id, without(s, away, p.gone)]).filter(([, end]) => end > 0)),
    minutes: cells.reduce((s, c) => s + c.minutes, 0), awayDays: cells.filter((c) => c.away.length > 0).length };
}

/** Кого показать: работающих и тех, у кого в этом периоде что-то было, даже если вход им уже закрыли. */
export function rowsOf(data: Data, days: Day[], serviceId: string, me: { userId: string; name: string }, now: number, wide: Wide = {}): Row[] {
  const order = new Map(data.services.map((s, i) => [s.id, i]));
  const busy = new Set([...data.shifts, ...data.away].map((x) => x.personId));
  const known = new Map<string, Parameters<typeof rowOf>[0]>(data.people.filter((p) => p.active || busy.has(p.id)).map((p) => [p.id, { id: p.id, name: p.name, services: p.memberships.map((m) => m.serviceId).filter((s) => order.has(s)), ...(!p.active && { gone: now }) }]));
  // Без права смотреть сотрудников имена известны только из отсутствий и своё.
  for (const a of data.away) if (!known.has(a.personId)) known.set(a.personId, { id: a.personId, name: a.personName, services: [] });
  if (!known.has(me.userId) && busy.has(me.userId)) known.set(me.userId, { id: me.userId, name: me.name, services: [] });
  // Переведён в другую службу: в списке сотрудников прежней его нет, а отработанные смены остались.
  for (const s of data.shifts) if (s.personName && !known.has(s.personId)) known.set(s.personId, { id: s.personId, name: s.personName, services: [] });
  const first = (p: { services: string[] }) => Math.min(...p.services.map((s) => order.get(s)!), order.size);
  return [...known.values()]
    .filter((p) => (serviceId ? p.services.includes(serviceId) || data.shifts.some((s) => s.serviceId === serviceId && s.personId === p.id) : p.services.length > 0 || busy.has(p.id)))
    .sort((a, b) => (serviceId ? 0 : first(a) - first(b)) || a.name.localeCompare(b.name, 'ru'))
    .map((p) => rowOf(p, data, days, wide));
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
