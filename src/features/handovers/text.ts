import type { Handover } from '../../api/handovers';

const CAUSE: Record<string, string> = {
  declined: 'Служба отказалась', no_answer: 'Служба не ответила в срок', nobody: 'В службе некому ответить', repeat: 'По заявке уже была передача',
};

export const STATE: Record<Handover['state'], [string, string]> = {
  waiting: ['Ждёт ответа', 'b-asg'], dispute: ['Решает диспетчер', 'b-need'], accepted: ['Принята', 'b-ok'],
  settled: ['Решил диспетчер', 'b-ok'], withdrawn: ['Отозвана', ''], closed: ['Заявка закрыта раньше', ''],
};

/** Почему решает диспетчер. Пусто — спора не было. */
export const causeText = (h: Handover): string => (h.cause ? CAUSE[h.cause] ?? '' : '');

/** Чем закончилось: одной строкой для завершённых. */
export function resultText(h: Handover): string {
  if (h.state === 'accepted') return `Приняла: ${h.answeredByName ?? h.toServiceName}`;
  if (h.state !== 'settled') return '';
  const who = h.decidedByName ? `, ${h.decidedByName}` : '';
  return `${h.decidedServiceId === h.fromServiceId ? 'Оставлена' : 'Передана'}: ${h.decidedServiceName ?? ''}${who}`;
}

/** Сколько минут осталось на ответ: 0 — время вышло, null — срока нет. */
export function answerLeft(h: Pick<Handover, 'respondBy'>, now: number): number | null {
  if (!h.respondBy) return null;
  const ms = Date.parse(h.respondBy) - now;
  return ms <= 0 ? 0 : Math.max(1, Math.round(ms / 60_000));
}
