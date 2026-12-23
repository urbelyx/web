import { useEffect, useRef } from 'react';
import { signals, type Signal } from '../../api/signals';
import { useLoad } from '../../app/useLoad';
import { beep, popup, useWakeSound } from '../../ui/alarm';
import { alertKey, kindText } from './texts';

function show(fresh: Signal[], onOpen: (s: Signal) => void) {
  const s = fresh[0]!;
  const what = [s.taskNumber ? `№${s.taskNumber}` : '', s.addressText ?? s.title].filter(Boolean).join(', ');
  popup(`Urbelyx: ${kindText(s).toLowerCase()}`, fresh.length > 1 ? `Сигналов: ${fresh.length}. Первый: ${what}` : what, 'urbelyx-signal', () => onOpen(s));
}

/** Сигналы, адресованные человеку, на любом экране панели: счётчик, звук, уведомление. Повтор озвучивается снова. */
export function useSignalAlert(personId: string | null, onOpen: (s: Signal) => void): { waiting: number } {
  const data = useLoad(() => signals.list({ scope: 'mine' }), 10_000, personId !== null);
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
  return { waiting: data.data?.filter((s) => s.state === 'open').length ?? 0 };
}
