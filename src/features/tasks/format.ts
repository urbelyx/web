export function duration(min: number): string {
  const m = Math.abs(min);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h >= 48) return `${Math.floor(h / 24)} дн`;
  if (h) return r ? `${h} ч ${r} мин` : `${h} ч`;
  return `${r} мин`;
}

const two = (n: number) => String(n).padStart(2, '0');

/** «14:20», «вчера 14:20» или «18.12 14:20». */
export function when(iso: string, now: number): string {
  const d = new Date(iso);
  const t = `${two(d.getHours())}:${two(d.getMinutes())}`;
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(new Date(now)) - day(d)) / 86400000);
  if (diff === 0) return t;
  if (diff === 1) return `вчера ${t}`;
  return `${two(d.getDate())}.${two(d.getMonth() + 1)} ${t}`;
}

/** «в 14:20», «вчера в 14:20» или «18.12 в 14:20». */
export function atTime(iso: string, now: number): string {
  const [time, day] = when(iso, now).split(' ').reverse();
  return day ? `${day} в ${time}` : `в ${time}`;
}

/** «с 14:20», «со вчера 14:20» или «с 18.12 14:20». */
export function since(iso: string, now: number): string {
  const t = when(iso, now);
  return t.startsWith('вчера') ? `со ${t}` : `с ${t}`;
}

export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}

/** Квартира для показа. Бот и СТЭК присылают голый номер («7»), в панели пишут и «кв. 7», и «офис 2». */
export function flat(premise: string | null | undefined): string {
  const p = premise?.trim() ?? '';
  return /^\d/.test(p) ? `кв. ${p}` : p;
}
