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

/** Сколько минут осталось на ответ; срока нет — null. */
export const answerLeft = (h: Pick<Handover, 'respondBy'>, now: number): number | null =>
  (h.respondBy ? Math.max(0, Math.ceil((Date.parse(h.respondBy) - now) / 60_000)) : null);
