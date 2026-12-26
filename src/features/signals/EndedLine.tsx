import { signals } from '../../api/signals';
import { useLoad } from '../../app/useLoad';
import { when } from '../tasks/format';
import { endedDangers } from './ended';

/** Под текстом обращения: «Пахнет газом» там остаётся и после того, как опасность сняли. Пока авария идёт, строку не показывают. */
export function EndedLine({ taskId, now }: { taskId: string; now: number }) {
  const { data } = useLoad(() => signals.dangersOf(taskId));
  const list = endedDangers(data ?? []);
  if (!list.length) return null;
  return (
    <div className="ended" role="note" aria-label="Чем закончилась авария">
      {list.map((e) => <p key={`${e.how}${e.at}`}><b>{e.how === 'resolved' ? 'Авария устранена' : 'Не авария'}: {e.titles.join(', ')}</b> {e.by}, {when(e.at, now)}</p>)}
    </div>
  );
}
