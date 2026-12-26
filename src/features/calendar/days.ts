// Дни календаря и время: всё по часам браузера.
export type View = 'week' | 'month';
export interface Day { at: number; end: number; n: number; weekend: boolean }

const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
/** Начало дня из поля даты. */
export const midnight = (date: string) => new Date(`${date}T00:00`).getTime();
/** Начало дня, следующего за датой: так ядро хранит конец «по 28 декабря включительно». */
export const dayAfter = (date: string) => { const d = new Date(`${date}T00:00`); d.setDate(d.getDate() + 1); return d.getTime(); };

/** Начало недели (понедельник) или месяца, в который попадает время. */
export function startOf(view: View, t: number): number {
  const d = new Date(t);
  return view === 'month' ? new Date(d.getFullYear(), d.getMonth(), 1).getTime()
    : new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)).getTime();
}

export function shift(view: View, from: number, by: number): number {
  const d = new Date(from);
  return view === 'month' ? new Date(d.getFullYear(), d.getMonth() + by, 1).getTime() : new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * by).getTime();
}

export function daysOf(view: View, from: number): Day[] {
  const d = new Date(from);
  const count = view === 'week' ? 7 : new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const at = (i: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
  return Array.from({ length: count }, (_, i) => ({ at: at(i).getTime(), end: at(i + 1).getTime(), n: at(i).getDate(), weekend: [0, 6].includes(at(i).getDay()) }));
}

/** Дата и время «с» и «до» из полей формы. Если «до» не позже «с» — смена кончается на следующий день. */
export function shiftTimes(date: string, from: string, to: string): [string, string] {
  const start = new Date(`${date}T${from}`);
  let end = new Date(`${date}T${to}`);
  if (end <= start) end = new Date(end.getTime() + DAY);
  return [start.toISOString(), end.toISOString()];
}

export const hm = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
export const dm = (t: number | string) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
export const dayTitle = (t: number) => new Date(t).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
export const weekday = (t: number) => new Date(t).toLocaleDateString('ru-RU', { weekday: 'short' });
/** Последний день отсутствия: конец — начало следующего дня, поэтому вычитаем миг. */
export const lastDay = (endsAt: string) => Date.parse(endsAt) - 1;

export function rangeTitle(view: View, days: Day[]): string {
  const [a, b] = [days[0]!.at, days.at(-1)!.at];
  if (view === 'week') return new Date(a).getMonth() === new Date(b).getMonth() ? `${new Date(a).getDate()}–${dm(b)} ${new Date(b).getFullYear()}` : `${dm(a)} — ${dm(b)} ${new Date(b).getFullYear()}`;
  const m = new Date(a).toLocaleDateString('ru-RU', { month: 'long' });
  return `${m.charAt(0).toUpperCase()}${m.slice(1)} ${new Date(a).getFullYear()}`;
}
