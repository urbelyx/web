import { admin } from '../../api/admin';
import { staff } from '../../api/staff';
import type { Person } from '../../api/types';
import type { Day } from './days';
import type { Data } from './rows';

/** Всё за период: службы, сотрудники, смены и отсутствия. */
export async function loadCalendar(days: Day[]): Promise<Data> {
  const [from, to] = [new Date(days[0]!.at).toISOString(), new Date(days.at(-1)!.end).toISOString()];
  const [list, people, away] = await Promise.all([admin.services(), admin.people().catch((e: unknown): Person[] => { if (code(e) === 'forbidden') return []; throw e; }), staff.absences(from, to)]);
  // Диспетчерская (служба по умолчанию) тоже дежурит, ставим её последней: чаще правят смены участков.
  const services = [...list].sort((a, b) => Number(a.isDefault) - Number(b.isDefault));
  const shifts = await Promise.all(services.map((s) => admin.duty(s.id, from, to).then((l) => l.map((x) => ({ ...x, serviceTitle: s.title })))));
  return { services, people, away, shifts: shifts.flat() };
}

const code = (e: unknown) => (e && typeof e === 'object' && 'code' in e ? (e as { code: unknown }).code : null);

/** Уже убрано (нами же до обрыва связи или другим человеком) — значит, сделано. */
export const orGone = (r: Promise<void>): Promise<void> => r.catch((e: unknown) => { if (code(e) !== 'not_found') throw e; });
