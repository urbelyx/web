import { useState } from 'react';
import { signals, type Signal } from '../../api/signals';
import type { Task } from '../../api/types';
import { useRun } from '../tasks/actions/useRun';
import { MergeForm, SplitForm } from './Join';
import { canSplit, named } from './oneDanger';

/**
 * «Объединить» и «Разделить» в карточке заявки. Стоит отдельно от самих сигналов: после объединения прежний сигнал исчезает,
 * а ответ, что получилось или почему нет, должен остаться на экране. s — идущая авария этой заявки.
 */
export function Dangers({ s, t, now, onReload }: { s: Signal | undefined; t: Task; now: number; onReload: () => void }) {
  const [open, setOpen] = useState<'merge' | 'split' | null>(null);
  const [said, setSaid] = useState('');
  const stop = () => { setOpen(null); onReload(); };
  const r = useRun(stop);
  const start = (how: 'merge' | 'split') => { r.clear(); setSaid(''); setOpen(how); };
  const run = (fn: (key: string) => Promise<void>, text: string) => void r.run(fn, () => { setSaid(text); stop(); });
  const may = !!s?.canConfirm && named(s).length > 0;
  const form = { t, busy: r.busy, onNo: () => { r.clear(); setOpen(null); } };
  if (!may && !open && !said && !r.error) return null;
  return (
    <div className="sigbtn join" role="group" aria-label="Одна опасность или разные">
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      {said && <p className="ok" role="status">{said}</p>}
      {open && !may && <><p role="alert">Пока вы выбирали, эта авария закончилась или её объединили с другой.</p><button className="btn sm" onClick={form.onNo}>Понятно</button></>}
      {may && open === 'merge' && <MergeForm {...form} s={s} onYes={(from, into, why) => run((k) => signals.merge(from, into, why, k), 'Объединено: теперь это одна опасность')} />}
      {may && open === 'split' && <SplitForm {...form} s={s} now={now} onYes={(d, ids, why) => run((k) => signals.split(d, ids, why, k), 'Разделено: о второй опасности позвали всех')} />}
      {may && !open && <>
        <button className="btn sm" onClick={() => start('merge')}>Объединить с другой</button>
        {canSplit(s).length > 0 && <button className="btn sm" onClick={() => start('split')}>Разделить</button>}
      </>}
    </div>
  );
}
