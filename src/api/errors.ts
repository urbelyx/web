import type { ApiError } from './types';

// Текст для человека. Ядро уже пишет сообщение по-русски; здесь — запасные тексты по коду.
const BY_CODE: Record<string, string> = {
  forbidden: 'Нет прав на это действие.',
  messenger_relink_required: 'MAX связан по-старому. Пусть сотрудник свяжет MAX заново в приложении, в профиле.',
  suggestion_outdated: 'Заявку уже изменили, подсказка больше не нужна.',
  resident_replies_disabled: 'Ответы жителям выключены. Включает администратор в разделе «Возможности».',
  no_resident_chat: 'Заявка пришла не из чата MAX: ответить жителю отсюда нельзя.',
  task_transferred: 'Заявку передали другому сотруднику или в другую службу.',
  task_closed: 'Заявка уже закрыта или отменена: исправить нельзя.',
  already_retried: 'Это сообщение уже отправлено повторно.',
  not_found: 'Заявка не найдена. Возможно, её уже убрали из списка.',
  conflict: 'Заявку уже изменили. Обновите карточку и посмотрите, что изменилось.',
  stale_version: 'Заявку только что изменил другой сотрудник. Карточка обновлена — посмотрите и повторите.',
  bad_status: 'Сейчас это действие недоступно: у заявки другое состояние.',
  already_taken: 'Заявку уже взял другой сотрудник.',
  quiet_task: 'Это старая заявка из прошлого, её можно только отменить.',
  not_in_service: 'Этот сотрудник не работает в службе заявки.',
  same_service: 'Заявка уже в этой службе.',
  bad_request: 'Ядро не приняло данные. Проверьте, что всё заполнено.',
  locked: 'Вход временно закрыт после неверных попыток. Попробуйте позже.',
  unauthorized: 'Неверный логин или пароль.',
  invalid_code: 'Код не подходит. Введите шесть цифр, которые сейчас показывает приложение.',
  second_factor_required: 'Нужен код из приложения-аутентификатора.',
  second_factor_setup_required: 'Сначала подключите второй шаг входа.',
  login_denied: 'Вход отклонён на телефоне.',
  challenge_expired: 'Время вышло. Войдите заново.',
  trusted_device_required: 'Сначала войдите в приложение Urbelyx на телефоне — начальник подтвердит телефон.',
  device_pending: 'Ваш телефон ждёт подтверждения начальника. После подтверждения войдите снова.',
  too_many_requests: 'Слишком много запросов подряд. Подождите минуту и повторите.',
};

export function errorText(e: unknown, fallback = 'Не получилось. Попробуйте ещё раз.'): string {
  if (e && typeof e === 'object' && 'code' in e) {
    const err = e as ApiError;
    const known = BY_CODE[err.code];
    if (err.code === 'stale_version' && known) return known;
    if (err.message && /[а-яё]/i.test(err.message) && !/[a-z]{3,} [a-z]{3,}/.test(err.message)) return err.message;
    return known ?? fallback;
  }
  if (e instanceof TypeError) return 'Нет связи с сервером. Проверьте сеть.';
  return fallback;
}
