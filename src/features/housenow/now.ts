import type { HouseNow, HouseNowOutage, HouseNowTask } from '../../api/houseNow';
import { plural, since, when } from '../tasks/format';

const NONE: Record<HouseNowOutage['resource'], string> = {
  cold_water: 'холодной воды', hot_water: 'горячей воды', heating: 'отопления', electricity: 'электричества', gas: 'газа',
};
const NAME: Record<HouseNowOutage['resource'], string> = {
  cold_water: 'холодная вода', hot_water: 'горячая вода', heating: 'отопление', electricity: 'электричество', gas: 'газ',
};

/** Отключение словами, которые диспетчер может сразу повторить жителю. */
export function outageText(o: HouseNowOutage, now: number): string {
  const where = o.places.length ? ` (${o.places.join(', ')})` : '';
  if (o.state === 'unconfirmed') return `Отключение не подтверждено: ${NAME[o.resource]}${where}`;
  if (o.state === 'planned') return `Будет отключение: ${NAME[o.resource]}${where}${o.startsAt ? `, ${since(o.startsAt, now)}` : ''}${o.endsAt ? ` до ${when(o.endsAt, now)}` : ''}`;
  const end = !o.endsAt ? 'срок не назван' : o.overdue ? `обещали к ${when(o.endsAt, now)}, срок прошёл` : `обещают к ${when(o.endsAt, now)}`;
  return `Нет ${NONE[o.resource]}${where}, ${end}`;
}

/** «кв. 12», «12» и «Кв 12» — одна квартира. */
const flatKey = (p: string | null | undefined) => (p ?? '').toLowerCase().replace(/[^0-9a-zа-яё/]+/g, '').replace(/^(квартира|кв)/, '');

export interface Line extends HouseNowTask { sameFlat: boolean }

/** Другие заявки дома: сначала из этой же квартиры, дальше как прислало ядро — аварии и новые сверху. */
export function others(d: HouseNow, premise: string | null | undefined, taskId?: string): { list: Line[]; total: number } {
  const key = flatKey(premise);
  const list = d.tasks.filter((t) => t.id !== taskId).map((t) => ({ ...t, sameFlat: !!key && flatKey(t.premise) === key }));
  // Своя заявка могла не попасть в первые 200, но в общем числе она есть.
  const own = taskId && (list.length < d.tasks.length || d.total > d.tasks.length) ? 1 : 0;
  return { list: [...list.filter((t) => t.sameFlat), ...list.filter((t) => !t.sameFlat)], total: d.total - own };
}

/** Кто работает по заявке и начал ли. Имя есть только у заявок, которые человек вправе открыть. */
export function progress(t: HouseNowTask, now: number): string {
  if (t.status === 'done') return 'работа сдана';
  if (!t.assigned) return 'никто не назначен';
  const who = t.assigneeName ?? 'исполнитель назначен';
  if (t.status !== 'in_progress') return `${who}, работа не начата`;
  return `${who}, ${t.away ? 'работа начата' : 'в работе'}${t.startedAt ? `${t.away ? '' : ' с'} ${when(t.startedAt, now)}` : ''}`;
}

/** Ничего нет — говорим ровно о том, что проверено. */
export function emptyText(d: HouseNow): string {
  if (!d.complete) return 'Других заявок вашей службы в доме нет. Заявки остальных служб вам не видны.';
  return d.outages?.length === 0 ? 'Других заявок и отключений в доме нет.' : 'Других заявок в доме нет.';
}

export function todayText(d: HouseNow): string {
  const n = d.today?.requests ?? 0;
  if (n < 2) return '';
  const p = d.today!.premises;
  return `Сегодня в доме ${n} ${plural(n, 'обращение', 'обращения', 'обращений')}${p ? ` из ${p} ${plural(p, 'квартиры', 'квартир', 'квартир')}` : ''}`;
}

export function ownerText(o: HouseNow['owner']): string {
  if (o.kind === 'own') return '';
  if (o.kind === 'unclear') return 'Чей дом, неясно, решает диспетчер.';
  return o.partnerTitle ? `Дом другой организации: ${o.partnerTitle}.` : 'Дом другой организации, какой именно, неизвестно.';
}
