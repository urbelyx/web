import { useEffect, useRef, useState } from 'react';
import { signals, type Signal } from '../../api/signals';
import { useLoad } from '../../app/useLoad';
import { usePulse } from '../../app/usePulse';
import { beep, popup, useWakeSound } from '../../ui/alarm';
import { brand } from '../../ui/brand';
import { alertKey, kindText } from './texts';

const POLL_MS = 10_000;
/** Столько раз подряд сервер может не ответить (минута, хватает на его обновление); дальше человек должен знать, что сигналы к нему не идут. */
const MISSES = 6;

function show(fresh: Signal[], onOpen: (s: Signal) => void) {
  const s = fresh[0]!;
  const what = [s.taskNumber ? `№${s.taskNumber}` : '', s.addressText ?? s.title].filter(Boolean).join(', ');
  popup(`${brand}: ${kindText(s).toLowerCase()}`, fresh.length > 1 ? `Сигналов: ${fresh.length}. Первый: ${what}` : what, 'urbelyx-signal', () => onOpen(s));
}

/**
 * Сигналы, адресованные человеку, на любом экране панели: счётчик, звук, уведомление. Повтор озвучивается снова.
 * silentSince — с какого времени сервер не отвечает: тишина в панели тогда не значит, что аварий нет.
 */
export function useSignalAlert(personId: string | null, onOpen: (s: Signal) => void): { waiting: number; silentSince: number | null } {
  const data = useLoad(() => signals.list({ scope: 'mine' }, AbortSignal.timeout(2 * POLL_MS)), 0, personId !== null);
  const [from] = useState(() => Date.now());
  // Считаем запросы, а не время: компьютер, проснувшийся утром, спросит один раз и получит ответ, это не поломка.
  const [asked, setAsked] = useState<{ after: number | null; times: number }>({ after: null, times: 0 });
  usePulse(POLL_MS, () => { setAsked((a) => ({ after: data.at, times: a.after === data.at ? a.times + 1 : 1 })); void data.reload(); }, personId !== null);
  const silent = asked.after === data.at && asked.times > MISSES;
  const seen = useRef<Set<string> | null>(null);
  const open = useRef(onOpen);
  useEffect(() => { open.current = onOpen; });
  useWakeSound();
  useEffect(() => {
    if (!personId || !data.data) return;
    const keys = data.data.map((s) => ({ s, key: alertKey(s, personId) })).filter((x) => x.key !== null);
    // Первая загрузка: старые сигналы видны в счётчике, звука о них нет.
    const fresh = seen.current ? keys.filter((x) => !seen.current!.has(x.key!)) : [];
    if (fresh.length) { beep(); show(fresh.map((x) => x.s), (s) => open.current(s)); }
    seen.current = new Set(keys.map((x) => x.key!));
  }, [data.data, personId]);
  return { waiting: data.data?.filter((s) => s.state === 'open').length ?? 0, silentSince: silent ? data.at ?? from : null };
}
