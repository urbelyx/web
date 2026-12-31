import type { AiStatus } from '../../api/stek';

export const WHY: Record<NonNullable<AiStatus['reason']>, { why: string; act: string }> = {
  quota: { why: 'кончился лимит', act: 'Продлите лимит в кабинете ИИ-сервиса.' },
  auth: { why: 'ключ не принят', act: 'Проверьте ключ ИИ-сервиса на сервере.' },
  refused: { why: 'сервис отклоняет запросы', act: 'Проверьте название модели и адрес ИИ-сервиса на сервере.' },
  network: { why: 'нет связи или он отвечает слишком долго', act: 'Обычно это проходит само. Если нет, проверьте интернет на сервере.' },
  helper: { why: 'не работает программа помощника', act: 'Перезапустите программу помощника на сервере.' },
};

export const tokens = (n: number) => n.toLocaleString('ru-RU');
export const lasts = (days: number | null | undefined) => (days == null ? '' : days === 0 ? ', хватит меньше чем на день' : days === 1 ? ', хватит примерно на день' : `, хватит на столько дней: ${days}`);

/** Самое важное одной строкой для любого экрана администратора; всё в порядке — null. Панель может оказаться новее ядра, поэтому расхода в ответе может не быть. */
export function aiTrouble(s: Omit<AiStatus, 'spend'> & { spend?: AiStatus['spend'] }): string | null {
  if (s.state === 'off') return null;
  if (s.state === 'failing' && s.reason) return `ИИ-сервис не отвечает: ${WHY[s.reason].why}. Бот отвечает жителям по своим правилам.`;
  if (s.spend?.low) return `Лимит ИИ заканчивается: осталось около ${tokens(s.spend.leftTokens ?? 0)} токенов${lasts(s.spend.daysLeft)}.`;
  if (s.spend?.limited) return 'Предел расхода ИИ на сегодня исчерпан. До полуночи бот отвечает по своим правилам.';
  return null;
}
