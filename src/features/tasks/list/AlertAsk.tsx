import { useState } from 'react';
import { beep, type notifyState } from '../../../ui/alarm';

interface Props { a: { perm: ReturnType<typeof notifyState>; ask: () => Promise<void> } }

/** Просьба разрешить уведомления браузера: без них о новой заявке при свёрнутой панели не узнать. */
export function AlertAsk({ a }: Props) {
  const [hidden, setHidden] = useState(() => sessionStorage.getItem('urbelyx.alertAsk') === 'no');
  if (a.perm !== 'default' || hidden) return null;
  const later = () => { sessionStorage.setItem('urbelyx.alertAsk', 'no'); setHidden(true); };
  return (
    <div className="ask" role="status">
      <span>Когда придёт сигнал или новая заявка, панель подаст звук. Разрешите уведомления, чтобы видеть их и при свёрнутой панели.</span>
      <button className="btn sm main" onClick={() => { void a.ask(); beep(); }}>Разрешить уведомления</button>
      <button className="btn sm" onClick={later}>Не сейчас</button>
    </div>
  );
}
