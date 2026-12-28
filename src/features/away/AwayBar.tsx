import { useState } from 'react';
import { plural } from '../tasks/format';
import { isEmergency, isLate } from '../tasks/model';
import type { Away, Held } from './away';

function summary({ tasks }: Held, now: number): string {
  const n = (label: string, k: number) => (k ? `${label}: ${k}` : '');
  return [`${tasks.length} ${plural(tasks.length, 'заявка', 'заявки', 'заявок')}`, n('аварийных', tasks.filter(isEmergency).length),
    n('просрочено', tasks.filter((t) => isLate(t, now)).length), n('уже начато', tasks.filter((t) => t.status === 'in_progress').length)].filter(Boolean).join(', ');
}

/** Над списком заявок: человек отсутствует, а заявки за ним остались. Сами они никому не перейдут. */
export function AwayBar({ held, failed, now, onOpen }: { held: Held[]; failed: boolean; now: number; onOpen: (who: Away) => void }) {
  const [open, setOpen] = useState<boolean | null>(null);
  if (failed) return <p className="quiet">Не удалось узнать, кто сейчас отсутствует. Заявки отсутствующих здесь не показаны.</p>;
  if (!held.length) return null;
  const total = held.reduce((n, h) => n + h.tasks.length, 0);
  const shown = open ?? held.length <= 3;
  return (
    <div className={`alert undel ${held.some((h) => h.tasks.some(isEmergency)) ? '' : 'warn'}`} role="status" aria-label="Заявки отсутствующих">
      <span><b>Исполнителя нет, а заявки за ним:</b> {total} {plural(total, 'заявка', 'заявки', 'заявок')}. Сами они другому не перейдут.</span>
      <button className="btn" onClick={() => setOpen(!shown)}>{shown ? 'Скрыть' : 'Показать'}</button>
      {shown && <ul>{held.map((h) => (
        <li key={h.who.id}><div><b>{h.who.name}</b><span className="dim"> · {h.who.why}</span></div>
          <div className="acts"><span>{summary(h, now)}</span><button className="btn sm" aria-label={`Раздать заявки: ${h.who.name}`} onClick={() => onOpen(h.who)}>Раздать</button></div></li>
      ))}</ul>}
    </div>
  );
}
