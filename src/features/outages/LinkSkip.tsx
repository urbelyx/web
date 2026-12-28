import { useState } from 'react';
import type { LinkResult } from '../../api/outages';
import type { Task } from '../../api/types';
import { wasHeard } from '../tasks/actions/useRun';

/** Отказ и версия заявки, которую сотрудник видел, когда подтверждал. */
export type Refusal = LinkResult & { version: number };
/** Заявка с тех пор изменилась (житель дописал, её исправили): причину по старому виду писать нельзя, сначала прочитать. */
export const outdated = (r: Refusal, t: Task) => r.code === 'stale_version' || r.version !== t.version;

// Почему ядро не связало обращение с отключением. Неоднозначное сотрудник связывает сам, с причиной; остальное — только на ремонт.
export function LinkSkip({ r, t, busy, onNote }: { r: Refusal; t: Task; busy: boolean; onNote: (note: string) => void }) {
  const [note, setNote] = useState('');
  // Отказали, но по словам причины подняли тревогу: заявка от этого и изменилась.
  if (wasHeard(r.message)) return <div className="note skip" role="alert">{r.message}</div>;
  if (outdated(r, t)) return <div className="note skip" role="alert">Заявка изменилась, пока вы решали. Прочитайте её и подтвердите заново.</div>;
  return (
    <div className="note skip" role="alert">
      {r.message ?? 'Связать не получилось'}
      {r.code === 'reason_needed' && (
        <>
          <textarea rows={2} maxLength={400} placeholder="Почему это из-за отключения" aria-label={`Причина связи №${t.number}`} value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn sm" disabled={busy || !note.trim()} onClick={() => onNote(note.trim())}>Связать с причиной</button>
        </>
      )}
    </div>
  );
}
