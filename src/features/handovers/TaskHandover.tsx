import { useEffect, useState } from 'react';
import { handovers, type Handover } from '../../api/handovers';
import type { Task } from '../../api/types';
import { duration } from '../tasks/format';
import { Decide } from './Decide';
import { answerLeft, causeText } from './text';

/** В карточке заявки: куда просят передать, почему и что с этим можно сделать. Пока не приняли, отвечает прежняя служба. */
export function TaskHandover({ t, now, onDone, onReload }: { t: Task; now: number; onDone: (text: string) => void; onReload: () => void }) {
  const [h, setH] = useState<Handover | null>(null);
  const id = t.handover?.id;
  const state = t.handover?.state;
  useEffect(() => {
    if (!id) return;
    let live = true;
    handovers.ofTask(t.id).then((x) => { if (live) setH(x); }, () => undefined);
    return () => { live = false; };
  }, [t.id, id, state]);
  if (!t.handover) return null;
  const left = answerLeft(t.handover, now);
  const full = h?.id === id ? h : null;
  return (
    <div className="handover" role="group" aria-label="Передача в другую службу">
      <b>{t.handover.state === 'dispute' ? 'Кто делает, решает диспетчер' : `Ждём ответа: ${t.handover.toServiceName}`}</b>
      {t.handover.state === 'waiting' && left !== null && <span className="dim"> {left ? `осталось ${duration(left)}` : 'время вышло, решит диспетчер'}</span>}
      {full && <>
        <p>{full.fromServiceName} → {full.toServiceName}: {full.reason}</p>
        {causeText(full) && <p>{causeText(full)}{full.answerReason ? `: ${full.answerReason}` : ''}</p>}
        <Decide key={full.state} h={full} onDone={onDone} onStale={onReload} />
      </>}
    </div>
  );
}
