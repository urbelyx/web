import { useState } from 'react';
import type { Task } from '../../../api/types';
import { useSettled } from '../../../ui/useSettled';
import { NOTHING, type Shown } from '../../signals/CardSignals';
import { isEmergency, isOpen } from '../model';

// Что случилось с открытой карточкой само: пришла авария, сдвинулись кнопки, отказ поднял тревогу.

/** Идёт ли по заявке авария — по заявке или по её сигналу, что узнали раньше, — и не сдвинулись ли только что кнопки. */
export function useAlarm(t: Task | null) {
  const [shown, onShown] = useState<Shown>(NOTHING);
  const alarm = !!t && (isEmergency(t) || (isOpen(t) && shown.alarm));
  const moving = useSettled(t?.id ?? '', `${alarm}:${t?.version}:${shown.look}`);
  return { alarm, moving, onShown };
}

/** Отказали, но по словам подняли тревогу: заявка от этого изменилась и форма закрылась, а объяснение должно остаться. */
export function useTold(t: Task | null) {
  const [last, setLast] = useState<{ id: string; text: string; version: number } | null>(null);
  const mine = last && last.id === t?.id ? last : null;
  const tell = (text: string) => { if (t) setLast({ id: t.id, text, version: t.version + 1 }); };
  return { text: mine?.text, version: mine?.version, tell, clear: () => setLast(null) };
}

export function Told({ told, onOk }: { told: ReturnType<typeof useTold>; onOk: () => void }) {
  if (!told.text) return null;
  return <div className="note told" role="alert">{told.text} <button className="lnk" onClick={() => { onOk(); told.clear(); }}>Понятно</button></div>;
}
