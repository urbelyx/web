import type { Absence } from '../../api/staff';
import { shiftTimes, ymd } from './days';
import type { Shift } from './rows';

/** Как повторять: сколько дней подряд ставим и какой длины круг. Будни — отдельно, по дням недели. */
export const REPEAT = {
  once: { title: 'Не повторять', on: 1, of: 1 },
  day3: { title: 'Сутки через трое', on: 1, of: 4 },
  two2: { title: 'Два через два', on: 2, of: 4 },
  work: { title: 'По будням', on: 5, of: 7 },
} as const;
export type Repeat = keyof typeof REPEAT;

const move = (date: string, months: number, days: number) => { const d = new Date(`${date}T00:00`); return ymd(new Date(d.getFullYear(), d.getMonth() + months, d.getDate() + days).getTime()); };
/** Последний день срока в столько месяцев: с 28 декабря на месяц — по 27 января. */
export const untilOf = (date: string, months: number) => move(date, months, -1);

/** Дни смен от первого дня по последний включительно. Круг считается от первого дня. */
export function repeatDays(date: string, until: string, r: Repeat): string[] {
  const out: string[] = [];
  for (let i = 0, d = date; d <= until && i < 100; i++, d = move(date, 0, i)) {
    const week = new Date(`${d}T00:00`).getDay();
    if (r === 'work' ? week % 6 !== 0 : i % REPEAT[r].of < REPEAT[r].on) out.push(d);
  }
  return out;
}

export interface Planned { date: string; startsAt: string; endsAt: string; /** Почему этот день пропускаем. */ skip: 'away' | 'busy' | null }

/** Что получится: те же правила, по которым ядро пропустит отсутствие и занятое время. Прошедшее не предлагаем. */
export function planOf(dates: string[], times: { start: string; end: string }, own: { shifts: Pick<Shift, 'startsAt' | 'endsAt'>[]; away: Pick<Absence, 'startsAt' | 'endsAt'>[] }, now: number): Planned[] {
  return dates.flatMap((date) => {
    const [startsAt, endsAt] = shiftTimes(date, times.start, times.end);
    if (Date.parse(endsAt) <= now) return [];
    const hit = (x: { startsAt: string; endsAt: string }) => Date.parse(x.startsAt) < Date.parse(endsAt) && Date.parse(x.endsAt) > Date.parse(startsAt);
    return [{ date, startsAt, endsAt, skip: own.away.some(hit) ? 'away' : own.shifts.some(hit) ? 'busy' : null }];
  });
}
