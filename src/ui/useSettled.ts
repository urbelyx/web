import { useLayoutEffect, useRef, useState } from 'react';

/** Сколько не принимать нажатия после того, как экран сдвинулся сам: палец уже шёл к прежней кнопке. */
export const SETTLE_MS = 800;

/**
 * Список обновился сам, и на место одной кнопки могла встать другая. Пока true, нажатия мышью и пальцем не проходят.
 * what — из чего видно, что кнопки сдвинулись; place — что открыто: открыли другое — это уже сделал человек, ждать незачем.
 */
export function useSettled(place: string, what: string): boolean {
  const [moving, setMoving] = useState(false);
  const last = useRef({ place, what });
  useLayoutEffect(() => {
    const was = last.current;
    last.current = { place, what };
    if (was.what === what || was.place !== place) return;
    setMoving(true);
    const id = setTimeout(() => setMoving(false), SETTLE_MS);
    return () => { clearTimeout(id); setMoving(false); };
  }, [place, what]);
  return moving;
}
