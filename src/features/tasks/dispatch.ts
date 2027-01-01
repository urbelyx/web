import type { Dispatch, TaskOffer } from '../../api/offers';
import type { Task } from '../../api/types';
import { plural, since, when } from './format';

// Подбор исполнителя словами. Решает ядро, здесь только текст.
export const COMPLEXITY = ['', 'простая', 'обычная', 'сложная'];

const DECLINED: Record<NonNullable<TaskOffer['reason']>, string> = {
  busy: 'занят', not_mine: 'не его работа', no_parts: 'нет материалов или инструмента', shift_ends: 'не успеет до конца смены', other: 'другая причина',
};
export const declinedText = (code: string | null | undefined) => DECLINED[(code ?? 'other') as keyof typeof DECLINED] ?? DECLINED.other;

/** Коротко для строки списка; пусто — подбора нет или о нём уже говорит бирка «нужен человек». */
export function dispatchText(d: Dispatch | null | undefined, now: number): string {
  if (!d) return '';
  if (d.state === 'waiting_shift') return `ожидает начала смены${d.waitingUntil ? `, ${when(d.waitingUntil, now)}` : ''}`;
  if (d.state === 'offering') return `предложена: ${d.pending} ${plural(d.pending, 'сотруднику', 'сотрудникам', 'сотрудникам')}`;
  return d.state === 'queued' ? 'подбираем исполнителя' : '';
}

/** Бирка состояния, пока заявку раздаёт подбор. */
export function dispatchBadge(t: Task): string | null {
  if (t.status !== 'new' || !t.dispatch) return null;
  if (t.dispatch.state === 'waiting_shift') return 'Ожидает начала смены';
  return t.dispatch.state === 'offering' ? 'Предложена' : null;
}

export function offerText(o: TaskOffer, now: number): string {
  if (o.status === 'accepted') return 'принял';
  if (o.status === 'declined') return `отказался: ${declinedText(o.reason)}${o.comment ? ` (${o.comment})` : ''}`;
  if (o.status === 'withdrawn') return 'предложение отозвано';
  return Date.parse(o.expiresAt) <= now ? 'не ответил вовремя, принять ещё может' : `ждём ответа ${since(o.offeredAt, now)}`;
}
