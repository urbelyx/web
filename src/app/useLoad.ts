import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

export interface Loaded<T> {
  data: T | null;
  error: unknown;
  loading: boolean;
  at: number | null;
  reload: () => Promise<void>;
}

// Загрузка с повтором раз в everyMs. Старые данные остаются на экране, пока идёт новая загрузка.
export function useLoad<T>(load: () => Promise<T>, everyMs = 0, enabled = true): Loaded<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(enabled);
  const [at, setAt] = useState<number | null>(null);
  const fn = useRef(load);
  useLayoutEffect(() => {
    fn.current = load;
  });
  const reload = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fn.current());
      setError(null);
      setAt(Date.now());
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (!enabled) return;
    const first = setTimeout(() => void reload(), 0);
    const id = everyMs ? setInterval(() => void reload(), everyMs) : undefined;
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [reload, everyMs, enabled]);
  return { data, error, loading, at, reload };
}
