import { useEffect, useRef, useState } from 'react';
import type { Task } from '../../api/types';
import { isEmergency, needsPerson } from './model';

/** Что требует диспетчера: нужен человек, возможная авария, житель написал. */
const wants = (t: Task) => !t.quiet && (needsPerson(t) || isEmergency(t) || !!t.residentWaiting);

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null;
  ctx ??= new AudioContext();
  return ctx;
}

/** Короткий двойной сигнал. Свой звук, без файлов. */
export function beep() {
  const a = audio();
  if (!a || a.state !== 'running') return;
  [0, 0.18].forEach((at, i) => {
    const o = a.createOscillator();
    const g = a.createGain();
    o.frequency.value = i ? 880 : 660;
    g.gain.setValueAtTime(0.0001, a.currentTime + at);
    g.gain.exponentialRampToValueAtTime(0.25, a.currentTime + at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + at + 0.15);
    o.connect(g).connect(a.destination);
    o.start(a.currentTime + at);
    o.stop(a.currentTime + at + 0.16);
  });
}

const canNotify = () => typeof window !== 'undefined' && 'Notification' in window;
export const notifyState = (): NotificationPermission | 'none' => (canNotify() ? Notification.permission : 'none');

function show(fresh: Task[], onOpen: (id: string) => void) {
  if (notifyState() !== 'granted' || !document.hidden) return;
  const t = fresh[0]!;
  const body = fresh.length > 1 ? `Новых заявок: ${fresh.length}. Первая: ${t.address.text}` : `№${t.number}, ${t.address.text}`;
  const n = new Notification('Urbelyx: заявка ждёт диспетчера', { body, tag: 'urbelyx-new', icon: '/favicon.svg' });
  n.onclick = () => { window.focus(); onOpen(t.id); n.close(); };
}

/** Сигнал о новых заявках, которые ждут человека. Первую загрузку не озвучиваем: это не новые. */
export function useAlert(all: Task[] | null, on: boolean, onOpen: (id: string) => void) {
  const seen = useRef<Set<string> | null>(null);
  const [perm, setPerm] = useState(notifyState);
  // Браузер даёт звук только после действия человека на странице.
  useEffect(() => {
    const wake = () => { void audio()?.resume(); };
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => { window.removeEventListener('pointerdown', wake); window.removeEventListener('keydown', wake); };
  }, []);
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
