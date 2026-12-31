import { useEffect, useRef, useState } from 'react';
import type { Task } from '../../api/types';
import { beep, canNotify, notifyState, popup } from '../../ui/alarm';
import { brand } from '../../ui/brand';
import { isEmergency, needsPerson } from './model';

/** Что требует диспетчера, но не приходит сигналом (features/signals): нет дежурного, житель написал.
 *  Авария, неизвестная тема, чужой дом и просрочка озвучиваются там, второго звука о том же нет. */
const SIGNALLED = ['unknown_topic', 'no_area', 'foreign_house', 'house_unclear', 'work_conflict'];
const wants = (t: Task) => !t.quiet && ((needsPerson(t) && !(t.hazard && isEmergency(t)) && !SIGNALLED.includes(t.attentionReason ?? '')) || !!t.residentWaiting);

function show(fresh: Task[], onOpen: (id: string) => void) {
  const t = fresh[0]!;
  const body = fresh.length > 1 ? `Новых заявок: ${fresh.length}. Первая: ${t.address.text}` : `№${t.number}, ${t.address.text}`;
  popup(`${brand}: заявка ждёт диспетчера`, body, 'urbelyx-new', () => onOpen(t.id));
}

/** Сигнал о новых заявках, которые ждут человека. Первую загрузку не озвучиваем: это не новые. */
export function useAlert(all: Task[] | null, on: boolean, onOpen: (id: string) => void) {
  const seen = useRef<Set<string> | null>(null);
  const [perm, setPerm] = useState(notifyState);
  useEffect(() => {
    if (!on || !all) return;
    const now = all.filter(wants);
    if (seen.current) {
      const fresh = now.filter((t) => !seen.current!.has(t.id));
      if (fresh.length) { beep(); show(fresh, onOpen); }
    }
    seen.current = new Set(now.map((t) => t.id));
  }, [all, on, onOpen]);
  const ask = async () => { if (canNotify()) setPerm(await Notification.requestPermission()); };
  return { perm, ask };
}
