import { useEffect } from 'react';
import { brand } from './brand';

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

export const canNotify = () => typeof window !== 'undefined' && 'Notification' in window;
export const notifyState = (): NotificationPermission | 'none' => (canNotify() ? Notification.permission : 'none');

/** Уведомление браузера, пока панель свёрнута. Значок обязан быть png: svg браузеры в уведомлениях не рисуют. */
export function popup(title: string, body: string, tag: string, onOpen: () => void) {
  if (notifyState() !== 'granted' || !document.hidden) return;
  const n = new Notification(title, { body, tag, icon: '/brand/icon.png' });
  n.onclick = () => { window.focus(); onOpen(); n.close(); };
}

const AGAIN_MS = 5 * 60_000;
/** Сигналы сюда не доходят: сказать звуком и уведомлением. again — повторять, пока не исправят: диспетчер мог отойти. */
export function useDeaf(why: string | null, again: boolean) {
  useEffect(() => {
    if (!why) return;
    const say = () => { beep(); popup(`${brand}: сигналы не приходят`, why, 'urbelyx-deaf', () => undefined); };
    say();
    const id = again ? setInterval(say, AGAIN_MS) : undefined;
    return () => clearInterval(id);
  }, [why, again]);
}

/** Браузер даёт звук только после действия человека на странице. */
export function useWakeSound() {
  useEffect(() => {
    const wake = () => { void audio()?.resume(); };
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    return () => { window.removeEventListener('pointerdown', wake); window.removeEventListener('keydown', wake); };
  }, []);
}
