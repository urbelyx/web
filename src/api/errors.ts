import type { ApiError } from './types';

// Текст для человека. Ядро уже пишет сообщение по-русски; здесь — запасные тексты по коду.
const BY_CODE: Record<string, string> = {
  forbidden: 'Нет прав на это действие.',
  not_found: 'Заявка не найдена. Возможно, её уже убрали из списка.',
  conflict: 'Заявку уже изменили. Обновите карточку и посмотрите, что изменилось.',
  bad_request: 'Ядро не приняло данные. Проверьте, что всё заполнено.',
  locked: 'Вход временно закрыт после неверных попыток. Попробуйте позже.',
  unauthorized: 'Неверный логин или пароль.',
};

export function errorText(e: unknown, fallback = 'Не получилось. Попробуйте ещё раз.'): string {
  if (e && typeof e === 'object' && 'code' in e) {
    const err = e as ApiError;
    const known = BY_CODE[err.code];
    if (err.message && /[а-яё]/i.test(err.message) && !/[a-z]{3,} [a-z]{3,}/.test(err.message)) return err.message;
    return known ?? fallback;
  }
  if (e instanceof TypeError) return 'Нет связи с сервером. Проверьте сеть.';
  return fallback;
}
