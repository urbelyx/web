import type { TaskReport } from '../../../api/reports';

type Hold = NonNullable<TaskReport['holdReason']>;
type Event = NonNullable<TaskReport['timeline']>[number]['event'];
type Field = NonNullable<TaskReport['changes']>[number]['field'];

export const STATE: Record<TaskReport['state'], [string, string]> = {
  uploading: ['Загружаются фото', 'b-work'],
  awaiting_worker: ['Ждёт работника', 'b-need'],
  awaiting_review: ['Ждёт решения', 'b-need'],
  accepted: ['Принят', 'b-done'],
  rejected: ['Не принят', 'b-emg'],
  submitted: ['Отправлен', 'b-done'],
  replaced: ['Заменён исправленным', 'b-closed'],
  recheck: ['Повторная проверка', 'b-work'],
};

export const HOLD: Record<Hold, string> = {
  content_changed: 'Заявку изменили, пока у работника не было связи',
  other_work: 'Работник сделал другое, не то, что в заявке',
  reassigned: 'Заявка сейчас у другого исполнителя',
  transferred: 'Заявка сейчас в другой службе',
  cancelled: 'Заявка отменена',
  closed: 'Заявка уже закрыта',
  already_done: 'По заявке уже есть отчёт о выполнении',
  author_off: 'Работника отключили, сама работа не сдана',
};

export const FIELD: Record<Field, string> = {
  address: 'Адрес', premise: 'Квартира', entrance: 'Подъезд', work_type: 'Вид работ', title: 'Что сделать', description: 'Описание',
};

/** Только порядок событий. Вывода «сделано до передачи» нет: работник мог о передаче не знать. */
export const EVENT: Record<Event, string> = {
  assigned: 'Заявку назначили работнику', performed: 'Работа выполнена, указал работник', composed: 'Отчёт составлен', sent: 'Отчёт отправлен',
  received: 'Сервер получил отчёт', photos_received: 'Пришли все фото', content_changed: 'Заявку изменили', reassigned: 'Заявку передали другому исполнителю',
  transferred: 'Заявку передали в другую службу', cancelled: 'Заявку отменили', closed: 'Заявку закрыли',
};

const FINISHED = ['cancelled', 'closed'];

/** Нынешний исполнитель уже приступил: о его работе решает человек, а не принятие отчёта. */
export const asksCurrentWork = (r: TaskReport) => !!r.currentWorkStarted && !r.otherWork && !FINISHED.includes(r.holdReason ?? '');

/** Что будет с заявкой, если принять отчёт. */
export function acceptEffect(r: TaskReport): string {
  if (r.otherWork) return 'Заявка останется открытой: работник сделал другое.';
  if (r.holdReason === 'cancelled') return 'Отчёт останется в истории, заявка останется отменённой.';
  if (r.holdReason === 'closed') return 'Отчёт останется в истории, заявка уже закрыта.';
  if (asksCurrentWork(r)) return 'Нынешний исполнитель уже приступил. Решите, что с его работой.';
  return 'Заявка закроется этим отчётом.';
}

/** Отчёт отключённого, фото которого уже не дойдут: сколько есть и сколько ждали. */
export const incomplete = (r: TaskReport): string | null =>
  r.authorOffAt && r.photosUploaded < r.photosExpected ? `Отчёт неполный: получено ${r.photosUploaded} из ${r.photosExpected} фото` : null;

/** Часы телефона расходятся с сервером: порядок событий может обманывать. Меньше пяти минут — не показываем. */
export function clockNote(r: TaskReport): string | null {
  const s = Math.abs(r.clockSkewSeconds ?? 0);
  return s < 300 ? null : `Часы телефона расходятся с сервером на ${Math.round(s / 60)} мин.`;
}
