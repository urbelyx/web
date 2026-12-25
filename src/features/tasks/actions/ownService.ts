import type { Can } from '../../../app/rights';
import type { Service, WorkType } from '../../../api/types';

/** Почему эту работу нельзя оставить у себя. Пусто — можно. Ядро в этих случаях отказывает: право только в своей службе. */
export const OTHER_WORK = 'Эту работу делает другая служба. Сообщите диспетчеру: передаёт он.';
/** То же, но человек может сам попросить другую службу. */
export const ASK_WORK = 'Эту работу делает другая служба. Нажмите «Другая служба» и попросите её принять заявку.';
export const OTHER_HOUSE = 'Дом закреплён за другим ЖЭУ. Сообщите диспетчеру: заявку заведёт он.';

/** Вид работ всегда уходит в свою службу (например, свет — электрикам), а у человека там права нет. */
export const isOtherWork = (can: Can, right: string, w: WorkType | undefined) => !!w?.overHouse && !!w.serviceId && !can.in(right, w.serviceId);

export interface Target { serviceId?: string; choose?: boolean; stop?: string }

/**
 * В какую службу пойдёт новая заявка у того, чьё право действует только в своих службах (мастер, начальник участка).
 * Свой дом — решает ядро; дом без ЖЭУ — своя служба (если их несколько — выбрать); чужие дом и работа — к диспетчеру.
 */
export function targetForNew(can: Can, services: Service[], unitId: string | undefined, w: WorkType | undefined): Target {
  if (can.org('tasks.create')) return {};
  if (isOtherWork(can, 'tasks.create', w)) return { stop: OTHER_WORK };
  if (unitId) return can.in('tasks.create', unitId) ? {} : { stop: OTHER_HOUSE };
  const own = services.filter((s) => can.in('tasks.create', s.id));
  return own.length === 1 ? { serviceId: own[0]!.id } : { choose: true };
}
