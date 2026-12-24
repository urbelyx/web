import { useState } from 'react';

/** Открытый отчёт и счётчик решений: после решения списки отчётов перечитываются. */
export function useReport() {
  const [id, setId] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  return { id, tick, open: (x: string) => setId(x), close: () => setId(null), changed: () => setTick((n) => n + 1) };
}
