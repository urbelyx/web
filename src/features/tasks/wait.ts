import type { Task } from '../../api/types';
import type { Can } from '../../app/rights';

type Reason = NonNullable<Task['wait']>['reason'];

/** Причины в том порядке, в каком их выбирают; список закрытый, он же в договоре. */
export const WAIT_REASON: [Reason, string][] = [
  ['resident', 'Жителя нет или просит позже'], ['material', 'Нужен материал'], ['other_service', 'Нужна другая служба'], ['contractor', 'Нужен подрядчик'],
  ['shutdown', 'Нужно отключение или погода'], ['decision', 'Нужно решение или деньги'], ['no_time', 'Не успели'],
];
const WAITS: Record<string, string> = {
  resident: 'ждёт жителя', material: 'ждёт материал', other_service: 'ждёт другую службу', contractor: 'ждёт подрядчика',
  shutdown: 'ждёт отключения или погоды', decision: 'ждёт решения', no_time: 'отложена',
};

const dayText = (iso: string) => iso.split('-').slice(1).reverse().join('.');
/** «ждёт материал до 30.12». */
export const waitText = (reason: string | null | undefined, until: string | null | undefined): string =>
  `${WAITS[reason ?? ''] ?? 'отложена'}${until ? ` до ${dayText(until)}` : ''}`;
export const waitLine = (t: Pick<Task, 'wait'>): string | null => (t.wait ? waitText(t.wait.reason, t.wait.until) : null);

/** Почему ожидание кончилось — для истории. Остальное видно по самому действию рядом. */
export const WAIT_ENDED: Record<string, string> = { returned: 'Больше не ждёт', expired: 'Пришёл день возврата', danger: 'Больше не ждёт: началась авария' };

/**
 * Откладывает исполнитель свою заявку, а в своей службе — мастер, начальник и его заместитель. Диспетчер (право на всю организацию)
 * за бригаду не откладывает. Аварию не откладывают. Окончательно решает ядро.
 */
export function canWait(t: Task, can: Can): boolean {
  if (t.quiet || t.emergency || (t.status !== 'assigned' && t.status !== 'in_progress')) return false;
  const lead = (p: string) => !can.org(p) && can.in(p, t.serviceId);
  return (can.self(t.assigneeId) && can.task('tasks.complete', t)) || lead('tasks.assign') || lead('tasks.confirm');
}

/** На сколько суток вперёд можно отложить: до года — начальник службы и его заместитель, остальные до 30 дней. Так же решает ядро. */
export const waitDays = (t: Pick<Task, 'serviceId'>, can: Can): number => (!can.org('tasks.handover') && can.in('tasks.handover', t.serviceId) ? 366 : 30);

/** Что будет, пока заявка ждёт. Молчат только два напоминания, остальное зовёт как обычно. */
export const WAIT_HINT = 'Срок не изменится, просрочка останется видна. До этого дня не напоминаем, что заявку не взяли или просрочили. Об опасности позовём сразу.';

/** День через n суток от сегодняшнего, как его хранит поле даты. */
export function dayAfter(n: number, now: number): string {
  const d = new Date(now);
  d.setDate(d.getDate() + n);
  return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
}

/** «3 заявки, ждут 2» — отложенные отдельно: сейчас они человека не занимают. */
export const waitingToo = (n: number | undefined): string => (n ? `, ждут ${n}` : '');
