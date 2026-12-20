import type { DutyShift } from '../../api/types';

const DAY = 86_400_000;

// Начало суток по местному времени.
export function dayStart(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// Смены по дням недели: смена через полночь попадает в оба дня.
export function byDay(shifts: DutyShift[], from: number, days = 7): { day: number; items: DutyShift[] }[] {
  return Array.from({ length: days }, (_, i) => {
    const day = from + i * DAY;
    const items = shifts.filter((s) => Date.parse(s.startsAt) < day + DAY && Date.parse(s.endsAt) > day)
      .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
    return { day, items };
  });
}

// Дата и время «с» и «до» из полей формы. Если «до» не позже «с» — смена кончается на следующий день.
export function shiftTimes(date: string, from: string, to: string): [string, string] {
  const start = new Date(`${date}T${from}`);
  let end = new Date(`${date}T${to}`);
  if (end <= start) end = new Date(end.getTime() + DAY);
  return [start.toISOString(), end.toISOString()];
}

export const hm = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
export const dayTitle = (t: number) => new Date(t).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
export { DAY };
