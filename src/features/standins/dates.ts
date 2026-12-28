import type { StandIn } from '../../api/standIns';

export const ymd = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const dm = (iso: string) => new Date(iso).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(' г.', '');

/** Дни из формы → срок для ядра. Сегодня — значит «сейчас»: задним числом назначать нельзя. Последний день входит целиком. */
export function period(from: string, to: string, now: number): { startsAt?: string; endsAt?: string } {
  const end = new Date(`${to}T00:00`);
  end.setDate(end.getDate() + 1);
  return { ...(from > ymd(now) ? { startsAt: new Date(`${from}T00:00`).toISOString() } : {}), ...(to ? { endsAt: end.toISOString() } : {}) };
}

/** «23 декабря 2026 — 10 января 2027», «с 23 декабря 2026, бессрочно». */
export function termText(s: Pick<StandIn, 'startsAt' | 'endsAt' | 'endedAt'>): string {
  const end = s.endedAt ?? (s.endsAt ? new Date(Date.parse(s.endsAt) - 1).toISOString() : null);
  return end ? `${dm(s.startsAt)} — ${dm(end)}` : `с ${dm(s.startsAt)}, бессрочно`;
}
