import { useRef, useState } from 'react';
import { errorText } from '../../../api/errors';

const newKey = () => crypto.randomUUID();
// end_changed — срок отсутствия уже изменили. danger_ended — опасность уже закончил или объединил другой. new_danger — то же для сигнала: пока его смотрели, назвали новую опасность. emergency_active — по заявке идёт авария, а на карточке её могло не быть.
const STALE = ['stale_version', 'new_danger', 'emergency_active', 'danger_ended', 'end_changed'];
const isStale = (e: unknown) => !!e && typeof e === 'object' && 'code' in e && STALE.includes((e as { code: string }).code);

// Одна кнопка — один запрос: пока идёт, кнопка выключена; ошибка показывается словами.
// После обрыва связи повтор идёт с тем же ключом операции; после ответа ядра ключ новый.
// Если заявку уже изменил другой человек — подгружаем свежую (onStale).
export function useRun(onStale?: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = useRef(newKey());
  async function run(fn: (key: string) => Promise<void>, onOk: () => void) {
    setBusy(true);
    setError('');
    try {
      await fn(key.current);
      key.current = newKey();
      onOk();
    } catch (e) {
      if (!(e instanceof TypeError)) key.current = newKey();
      setError(errorText(e));
      if (isStale(e)) onStale?.();
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run, clear: () => setError('') };
}
