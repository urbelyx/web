import { useEffect, useLayoutEffect, useRef } from 'react';

/** Звать fn раз в ms, даже когда панель свёрнута: диспетчер весь день работает и в других программах, а об аварии должен узнать сразу. */
export function usePulse(ms: number, fn: () => void, on: boolean): void {
  const run = useRef(fn);
  useLayoutEffect(() => { run.current = fn; });
  useEffect(() => {
    if (!on) return;
    let last = Date.now();
    const beat = () => { last = Date.now(); run.current(); };
    const id = setInterval(beat, ms);
    const awake = new Worker(new URL('./pulse.worker.ts', import.meta.url), { type: 'module' });
    // Свой таймер сработал вовремя — второй раз не зовём.
    awake.onmessage = () => { if (Date.now() - last >= ms * 0.9) beat(); };
    awake.postMessage(ms);
    return () => { clearInterval(id); awake.terminate(); };
  }, [ms, on]);
}
