import type { Directory } from '../../api/load';
import type { Task, TaskStatus } from '../../api/types';

export const OPEN: TaskStatus[] = ['new', 'assigned', 'in_progress', 'done'];
export const isOpen = (t: Task) => OPEN.includes(t.status);
export const isActive = (t: Task) => t.status === 'new' || t.status === 'assigned' || t.status === 'in_progress';

export const STATUS: Record<TaskStatus, [string, string]> = {
  new: ['Новая', 'b-new'],
  assigned: ['Назначена', 'b-asg'],
  in_progress: ['В работе', 'b-work'],
  done: ['Ждёт подтверждения', 'b-done'],
  closed: ['Закрыта', 'b-closed'],
  cancelled: ['Отменена', 'b-canc'],
};

const REASON: Record<string, string> = {
  unknown_topic: 'Тема не распознана',
  no_one_on_duty: 'Нет дежурного',
  no_area: 'Не указано ЖЭУ',
  foreign_house: 'Чужой дом',
  house_unclear: 'Неясно, чей дом',
  work_conflict: 'Неясно, кто выполняет',
  not_accepted: 'Никто не принял',
  all_declined: 'Все отказались',
  no_candidates: 'Подходящих нет на смене',
  no_schedule: 'График не заполнен',
  no_specialty: 'Назначьте исполнителя',
  due_before_shift: 'Срок раньше смены',
  switched_off: 'Назначьте исполнителя',
  outage_check: 'Отключение?',
  outage_overdue: 'Ресурс дали?',
  call_mismatch: 'Сверьте с записью СТЭК',
  wait_over: 'Пора вернуться, исполнителя нет',
};
export const reasonText = (code: string | null | undefined) => (code ? (REASON[code] ?? 'Нужен человек') : 'Нужен человек');

/** Чем закончилась заявка без нашего выезда. Контакты и передача ремонтом не считаются. */
export const RESOLUTION: Record<string, string> = {
  consultation: 'Консультация', solved_by_phone: 'Решено по телефону',
  contacts_given: 'Предоставлены контакты', passed_to_partner: 'Передано другой организации',
};

export const SOURCE: Record<string, string> = { call: 'Звонок', messenger: 'MAX', manual: 'Вручную' };

/** Когда поступил последний звонок. В списке есть заявки из других источников, и стоят они не по времени. */
export function lastCall(tasks: Pick<Task, 'source' | 'receivedAt'>[]): string | null {
  const calls = tasks.filter((t) => t.source.kind === 'call').map((t) => t.receivedAt);
  return calls.length > 0 ? calls.reduce((a, b) => (Date.parse(b) > Date.parse(a) ? b : a)) : null;
}
export const UP = ['', 'поднята к мастеру', 'поднята к начальнику', 'поднята к директору'];
export const UP_SHORT = ['', '↑ мастеру', '↑ начальнику', '↑ директору'];

/** Дом закреплён за службой, которую человек по правам не видит: участок у дома есть, но не его. */
export const OTHER_UNIT = 'другого ЖЭУ';

export interface Names {
  /** known — имя из самой заявки: справочник по правам виден не весь (работник не видит себя), а в заявке имя есть. */
  service: (id: string | null | undefined, known?: string | null) => string;
  person: (id: string | null | undefined, known?: string | null) => string;
  workType: (id: string | null | undefined) => string;
  unitOfHouse: (houseId: string | null | undefined) => string | null;
}

export function makeNames(d: Directory | null): Names {
  const svc = new Map(d?.services.map((s) => [s.id, s.title]));
  const ppl = new Map(d?.people.map((p) => [p.id, p.name]));
  const wt = new Map(d?.workTypes.map((w) => [w.id, w.title]));
  const unit = new Map(d?.houseService.map((h) => [h.houseId, h.serviceId]));
  return {
    service: (id, known) => (id ? (svc.get(id) ?? (known || 'служба')) : known ?? ''),
    person: (id, known) => (id ? (ppl.get(id) ?? (known || 'сотрудник')) : known ?? ''),
    workType: (id) => (id ? (wt.get(id) ?? '') : ''),
    unitOfHouse: (h) => {
      const s = h ? unit.get(h) : undefined;
      return s ? (svc.get(s) ?? (d?.services.length ? OTHER_UNIT : null)) : null;
    },
  };
}

/** Уточнение к виду работ. Ядро пишет его в заголовок как «вид работ: уточнение» (словарь сокращений СТЭК).
 *  У ручной заявки и сообщения MAX заголовок свой — он и есть уточнение. Пусто — уточнения нет. */
export function clarification(t: Task, wt: string): string | null {
  if (!wt) return null;
  const head = `${wt}: `;
  if (t.title.startsWith(head)) return t.title.slice(head.length).trim() || null;
  return t.title.trim().toLowerCase() === wt.toLowerCase() ? null : t.title.trim();
}

/** Описание беды — тоже уточнение: переспрашивать жителя незачем. Не считаем текст помощника по домовому чату
 *  (квартиры в нём нет) и слова, которые только повторяют вид работ. */
export function described(t: Task, wt: string): string | null {
  const text = t.description?.trim();
  if (!text || t.aiCreated) return null;
  return [wt, t.title].some((x) => x.trim().toLowerCase() === text.toLowerCase()) ? null : text;
}

/** Что программа не смогла определить сама: вид работ, уточнение, ЖЭУ дома. Только для открытых заявок. */
export type Gap = 'wt' | 'clar' | 'unit';
export const GAP_TEXT: Record<Gap, string> = { wt: 'без вида работ', clar: 'без уточнения', unit: 'дом не за ЖЭУ' };
export function gaps(t: Task, names: Names): Gap[] {
  if (!isActive(t)) return [];
  const wt = names.workType(t.workTypeId) || t.workTypeTitle || '';
  const out: Gap[] = [];
  if (!wt) out.push('wt');
  else if (!clarification(t, wt) && !described(t, wt)) out.push('clar');
  if (!names.unitOfHouse(t.address.houseId)) out.push('unit');
  return out;
}

/** Сколько минут осталось до срока (меньше нуля — просрочено). */
export const minutesLeft = (t: Task, now: number) => Math.round((Date.parse(t.dueAt) - now) / 60000);
export const isLate = (t: Task, now: number) => isActive(t) && minutesLeft(t, now) < 0;
/** Авария идёт сейчас — решает ядро. По emergencyGroup и hazard судить нельзя: они остаются и после «Авария устранена». */
export const isEmergency = (t: Task) => isOpen(t) && t.emergency && !t.quiet;
export const needsPerson = (t: Task) => isOpen(t) && t.needsAttention;

export type TabKey = 'need' | 'wrote' | 'emg' | 'free' | 'late' | 'work' | 'done' | 'all';
export const TAB_TITLE: Record<TabKey, string> = {
  need: 'Нужен человек', wrote: 'Житель написал', emg: 'Аварии', free: 'Не назначены', late: 'Просрочены', work: 'В работе', done: 'Ждут подтверждения', all: 'Все',
};

export function inTab(k: TabKey, t: Task, now: number): boolean {
  if (t.quiet) return false;
  switch (k) {
    case 'need': return needsPerson(t);
    case 'wrote': return !!t.residentWaiting;
    case 'emg': return isEmergency(t);
    case 'free': return t.status === 'new' && !t.assigneeId && !t.needsAttention;
    case 'late': return isLate(t, now);
    case 'work': return t.status === 'assigned' || t.status === 'in_progress';
    case 'done': return t.status === 'done';
    case 'all': return true;
  }
}

/** Вкладки по правам: кто разбирает — первая «Нужен человек», кто подтверждает — «Ждут подтверждения», кто делает — «В работе»: это его заявки. */
export function tabsFor(can: (p: string) => boolean): TabKey[] {
  if (can('tasks.assign') && !can('tasks.confirm')) return ['need', 'wrote', 'emg', 'free', 'late', 'work', 'all'];
  if (can('tasks.assign') && can('tasks.confirm')) return ['done', 'need', 'wrote', 'emg', 'free', 'late', 'work', 'all'];
  if (can('tasks.complete')) return ['work', 'emg', 'late', 'done', 'all'];
  return ['emg', 'late', 'work', 'done', 'all'];
}

/** Где человека ждёт дело, по важности. */
const URGENT: TabKey[] = ['emg', 'need', 'wrote', 'free', 'late', 'work'];

/** С какой вкладки начать. Своя первая пуста — с той, где есть дело. Диспетчер (onCall) остаётся на «Нужен человек»: новые звонки приходят туда. */
export const firstTab = (tabs: TabKey[], count: (k: TabKey) => number, onCall: boolean): TabKey =>
  (count(tabs[0]!) || onCall ? tabs[0]! : URGENT.find((k) => tabs.includes(k) && count(k)) ?? tabs[0]!);

/** Что ещё ждёт человека, когда открытая вкладка пуста. */
export const elsewhere = (tabs: TabKey[], tab: TabKey, count: (k: TabKey) => number): TabKey[] =>
  URGENT.filter((k) => k !== 'work' && k !== tab && tabs.includes(k) && count(k) > 0);

/** Слова обращения одной строкой, без служебной приписки бота. */
export const spoken = (t: Task): string =>
  (t.description ?? '').split('\n').map((x) => x.trim()).filter((x) => x && !x.startsWith('Подано жителем')).join('. ');

/** Работу вернули, и она снова у исполнителя. */
export const sentBack = (t: Task): boolean => !!t.returnReason && (t.status === 'assigned' || t.status === 'in_progress');

/** Порядок: авария, просрочено, меньше часа, остальное — новые сверху. */
export function rank(t: Task, now: number): number {
  if (isEmergency(t)) return 0;
  if (isLate(t, now)) return 1;
  if (isActive(t) && minutesLeft(t, now) < 60) return 2;
  return 3;
}

export function sortTasks(list: Task[], now: number): Task[] {
  return [...list].sort((a, b) => rank(a, now) - rank(b, now) || Date.parse(b.receivedAt) - Date.parse(a.receivedAt));
}

/** Порядок приёмки: возможные аварии, затем кто ждёт дольше; время неизвестно — в конец. */
export function acceptOrder(list: Task[]): Task[] {
  const at = (t: Task) => Date.parse(t.doneAt ?? '') || Infinity;
  return [...list].sort((a, b) => Number(isEmergency(b)) - Number(isEmergency(a)) || (at(a) === at(b) ? 0 : at(a) - at(b)));
}

/** Ещё обращения по тому же дому и виду работ за час — подсказка, не склейка. */
export function sameHouse(t: Task, all: Task[]): number {
  if (!isOpen(t) || !t.workTypeId || !t.address.houseId) return 0;
  const at = Date.parse(t.receivedAt);
  return all.filter((x) => x.id !== t.id && isOpen(x) && !x.quiet && x.address.houseId === t.address.houseId
    && x.workTypeId === t.workTypeId && Math.abs(Date.parse(x.receivedAt) - at) <= 3600_000).length;
}
