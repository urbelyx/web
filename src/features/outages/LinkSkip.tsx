import { useState } from 'react';
import type { LinkResult } from '../../api/outages';

// Почему ядро не связало обращение с отключением. Неоднозначное сотрудник связывает сам, с причиной; остальное — только на ремонт.
export function LinkSkip({ r, number, busy, onNote }: { r: LinkResult; number: number; busy: boolean; onNote: (note: string) => void }) {
  const [note, setNote] = useState('');
  return (
    <div className="note skip" role="alert">
      {r.message ?? 'Связать не получилось'}
      {r.code === 'reason_needed' && (
        <>
          <textarea rows={2} maxLength={400} placeholder="Почему это из-за отключения" aria-label={`Причина связи №${number}`} value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn sm" disabled={busy || !note.trim()} onClick={() => onNote(note.trim())}>Связать с причиной</button>
        </>
      )}
    </div>
  );
}
