import { createContext, useContext, useRef, useState } from 'react';
import { errorText, unsure } from '../../../api/errors';

const newKey = () => crypto.randomUUID();
// idempotency_key_reused — первая отправка, на которую не было ответа, уже записана. end_changed — срок отсутствия уже изменили. danger_ended — опасность уже закончил или объединил другой. new_danger — то же для сигнала: пока его смотрели, назвали новую опасность. emergency_active — по заявке идёт авария, а на карточке её могло не быть.
const STALE = ['stale_version', 'new_danger', 'emergency_active', 'danger_ended', 'end_changed', 'idempotency_key_reused'];
const isStale = (e: unknown) => !!e && typeof e === 'object' && 'code' in e && STALE.includes((e as { code: string }).code);

/** Кому показать отказ, по словам которого подняли тревогу: сама форма после этого закроется вместе с текстом ошибки. */
export const Heard = createContext<((text: string) => void) | null>(null);
/** В отказе сказано, что людей уже позвали. */
export const wasHeard = (text: string | undefined) => !!text?.includes('сигнал об аварии отправлен');

// Одна кнопка — один запрос: пока идёт, кнопка выключена; ошибка показывается словами.
// Ответа ядра нет (обрыв связи, ошибка шлюза, вышло время) — повтор идёт с тем же ключом операции; после ответа ядра ключ новый.
// Если заявку уже изменил другой человек или по словам к отказу подняли тревогу — подгружаем свежую (onStale).
export function useRun(onStale?: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = useRef(newKey());
  const again = useRef(false);
  const tell = useContext(Heard);
  async function run(fn: (key: string) => Promise<void>, onOk: () => void) {
    setBusy(true);
    setError('');
    try {
      await fn(key.current);
      key.current = newKey();
      again.current = false;
      onOk();
    } catch (e) {
      again.current = unsure(e, again.current);
      if (!again.current) key.current = newKey();
      const text = errorText(e);
      const heard = wasHeard(text);
      if (heard && tell) tell(text); else setError(text);
      if (isStale(e) || heard) onStale?.();
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run, clear: () => setError('') };
}
