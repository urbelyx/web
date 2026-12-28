import type { SignalRules, SignalStep } from '../../api/signals';
import { TARGET } from '../signals/texts';

export type RuleKey = { [K in keyof SignalRules]-?: NonNullable<SignalRules[K]> extends { steps: SignalStep[] } ? K : never }[keyof SignalRules];

export const RULES: [RuleKey, string][] = [
  ['emergency', 'Авария и признаки опасности'], ['overdue', 'Просрочена'], ['notTaken', 'Не взяли в работу'], ['unclassified', 'Тема не распознана'],
  ['review', 'Приёмка работы'], ['reviewEmergency', 'Приёмка аварийной работы'], ['notAccepted', 'Исполнители отказались или молчат'], ['needsManual', 'Распределить вручную'],
  ['reportConfirm', 'Работник должен подтвердить отчёт'], ['reportReview', 'Отчёт ждёт решения'], ['transferRequest', 'Просьба принять в службу'],
  ['transferDispute', 'Спор о службе'], ['outageCheck', 'Уточнить отключение'],
  ['unparsed', 'Программа не разобрала сообщение жителя'],
];

export const TARGETS: SignalStep['to'] = ['duty_dispatcher', 'all_dispatchers', 'service_lead', 'chief', 'deputy', 'master', 'acceptor', 'dispatch_lead', 'director', 'person'];

export const minutesText = (m: number) => (m >= 60 && m % 60 === 0 ? `${m / 60} ч` : `${m} мин`);
export const stepText = (s: SignalStep, i: number) => `${i === 0 ? 'сразу' : `через ${minutesText(s.afterMinutes)}`} ${s.to.map((k) => TARGET[k]).join(', ') || 'никому'}`;

const within = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;

/** То же, что проверит ядро, но словами сразу. Пусто — можно сохранять. */
export function badRules(v: SignalRules): string {
  for (const [k, title] of RULES) {
    const r = v[k];
    if (!r) continue;
    if (r.steps.some((s) => !s.to.length)) return `${title}: у ступени не выбран получатель`;
    if (r.steps.some((s) => s.to.length > 6)) return `${title}: не больше шести получателей в ступени`;
    if (r.steps.slice(1).some((s) => !within(s.afterMinutes, 1, 10080))) return `${title}: между ступенями от 1 минуты до 7 дней`;
    if (!within(r.repeatMinutes, 5, 10080) || !within(r.controlMinutes, 5, 10080)) return `${title}: повтор и проверка от 5 минут до 7 дней`;
  }
  if (!within(v.reviewDigestHours, 1, 720) || !within(v.reviewEmergencyDigestHours, 1, 720)) return 'Приёмка в сводку: от 1 до 720 часов';
  return v.digestAt ? '' : 'Укажите время сводки';
}
