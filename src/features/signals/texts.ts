import type { Signal, SignalDanger, SignalKind, SignalTarget } from '../../api/signals';

export const KIND: Record<SignalKind, string> = {
  emergency: 'Возможная авария', overdue: 'Просрочена', not_taken: 'Не взяли в работу', unclassified: 'Нужно разобрать',
  review: 'Ждёт приёмки', not_accepted: 'Никто не принял', needs_manual: 'Распределить вручную', report_confirm: 'Подтвердите отчёт',
  report_review: 'Отчёт ждёт решения', transfer_request: 'Просят принять в службу', transfer_dispute: 'Спор о службе', outage_check: 'Уточните отключение', unparsed: 'Прочитайте сообщение',
};
export const kindText = (s: Pick<Signal, 'kind' | 'confirmed'>) => (s.kind === 'emergency' && s.confirmed ? 'Авария подтверждена' : KIND[s.kind]);
export const kindClass = (k: SignalKind) => (k === 'emergency' ? 'b-emg' : k === 'overdue' || k === 'not_taken' || k === 'unclassified' || k === 'not_accepted' ? 'b-need' : 'b-new');

/** Сигнал о приёмке: «Принять сигнал» здесь читают как «принять работу», а кнопка только говорит «этим занимаюсь». */
export const aboutAcceptance = (k: SignalKind) => k === 'review' || k === 'report_review';

export const TARGET: Record<SignalTarget, string> = {
  duty_dispatcher: 'дежурный диспетчер', all_dispatchers: 'все доступные диспетчеры', service_lead: 'ответственный службы', chief: 'начальник службы',
  deputy: 'заместитель', master: 'мастер', acceptor: 'кто принимает работу', dispatch_lead: 'начальник диспетчерской', director: 'директор',
  person: 'названный сотрудник', reserve: 'резервный получатель',
};

/** Опасность и где она. Название присылает ядро: новый вид появляется без новой версии панели. */
export const dangerText = (d: Pick<SignalDanger, 'title' | 'places'>) => (d.places.length ? `${d.title} (${d.places.join('; ')})` : d.title);

/** Повторный сигнал тому же человеку — снова новый: его надо показать и озвучить ещё раз. */
export function alertKey(s: Signal, personId: string): string | null {
  if (s.state !== 'open') return null;
  const me = s.recipients.find((r) => r.personId === personId);
  return me ? `${s.id}:${me.notifiedAt}` : null;
}

/** Какие кнопки и строки у сигнала сейчас: изменилось — всё ниже на экране сдвинулось. */
export const buttonsOf = (s: Signal) => [s.id, s.state, s.canAccept, s.canRelease, s.canConfirm, s.confirmed, s.dangers?.length ?? 0].join(':');

/** Сначала то, что ещё никто не принял, внутри — аварии, затем давние. */
export function sortSignals(list: Signal[]): Signal[] {
  const rank = (s: Signal) => (s.state === 'open' ? 0 : 2) + (s.kind === 'emergency' ? 0 : 1);
  return [...list].sort((a, b) => rank(a) - rank(b) || Date.parse(a.openedAt) - Date.parse(b.openedAt));
}
