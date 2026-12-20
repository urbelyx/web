import { useState } from 'react';
import { errorText } from '../../../api/errors';

// Одна кнопка — один запрос: пока идёт, кнопка выключена; ошибка показывается словами.
export function useRun() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(fn: () => Promise<void>, onOk: () => void) {
    setBusy(true);
    setError('');
    try {
      await fn();
      onOk();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, run, clear: () => setError('') };
}
