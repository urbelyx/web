import type { Signal, SignalWork } from '../../api/signals';

/** Работы по одной опасности. main — о ней зовёт сигнал; остальное присоединили к аварии сами обращения соседей. */
export interface Crew { key: string; title: string | null; main: boolean; busy: SignalWork[]; free: SignalWork[] }

const ORDER = ['in_progress', 'done', 'assigned'];
/** Отсутствующий первым: его работу надо передать, и под «Ещё» она спрятаться не должна. */
const byState = (a: SignalWork, b: SignalWork) => Number(!!b.away) - Number(!!a.away) || ORDER.indexOf(a.status) - ORDER.indexOf(b.status);

const crew = (key: string, title: string | null, main: boolean, works: SignalWork[]): Crew =>
  ({ key, title, main, busy: works.filter((w) => w.assigned).sort(byState), free: works.filter((w) => !w.assigned) });

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Кто чем занят — отдельно по каждой опасности: по газу работа идёт, а щиток могли забыть. Десять обращений об одном потопе — одна работа,
 * поэтому незанятые обращения рядом с занятым не беда, а опасность, где не занят никто, видна сразу.
 */
export function crews(s: Pick<Signal, 'works' | 'dangers' | 'state'>): Crew[] {
  const works = s.works ?? [];
  if (s.state === 'ended' || !works.length) return [];
  const list = (s.dangers ?? []).map((d) => ({ d, works: works.filter((w) => d.reports.some((r) => r.taskId === w.taskId)) })).filter((x) => x.works.length);
  if (!list.length) return [crew('all', null, true, works)];
  const named = new Set(list.flatMap((x) => x.works.map((w) => w.taskId)));
  const rest = works.filter((w) => !named.has(w.taskId));
  const many = list.length > 1;
  const out = list.map(({ d, works: own }) => crew(d.id, many ? capital([d.title, d.places.join('; ')].filter(Boolean).join(', ')) : null, true, own));
  return rest.length ? [...out, crew('rest', 'Другие обращения этой аварии', false, rest)] : out;
}

/** Службы незанятых обращений: кому звонить, чтобы назначили. */
export const services = (list: SignalWork[]) => [...new Set(list.map((w) => w.serviceName))].join(', ');
