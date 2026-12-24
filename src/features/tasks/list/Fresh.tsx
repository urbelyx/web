import { loadStekStatus } from '../../../api/load';
import type { Task } from '../../../api/types';
import { useLoad } from '../../../app/useLoad';
import { when } from '../format';
import { lastCall } from '../model';

const hm = (at: number) => new Date(at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

/** «с 14:20», «со вчера 14:20» или «с 18.12 14:20». */
function since(iso: string, now: number): string {
  const t = when(iso, now);
  return t.startsWith('вчера') ? `со ${t}` : `с ${t}`;
}

/**
 * Свежесть данных: когда обновился список и доходят ли звонки из СТЭК. Программа СТЭК может быть на связи, а звонки — стоять, поэтому
 * время — последнего принятого чтения звонков. Последний звонок показываем всегда: если СТЭК отдаёт старые данные, заметит только человек.
 */
export function Fresh({ at, calls, now }: { at: number | null; calls: Task[] | null; now: number }) {
  const stek = useLoad(loadStekStatus, 60_000);
  const a = stek.data?.find((x) => x.connector === 'accounting') ?? stek.data?.[0];
  const read = a?.streams.find((s) => s.stream === 'calls')?.lastReadAt ?? a?.lastHeartbeatAt;
  // Начальник участка видит только свои заявки: последний звонок в чужое ЖЭУ ему не показан, и время сбивало бы с толку.
  const last = calls && lastCall(calls);
  return (
    <>
      {a && (a.stale
        ? <span className="stek stale" role="status" title="Новые звонки пока смотрите в самой СТЭК. Сюда они придут, когда связь восстановят">Звонки из СТЭК не приходят{read ? ` ${since(read, now)}` : ''}</span>
        : <span className="stek" title={read ? `Звонки прочитаны: ${when(read, now)}` : undefined}>СТЭК на связи{last ? `, последний звонок ${when(last, now)}` : ''}</span>)}
      {at && <span className="stek" title="Список обновляется сам каждые 20 секунд">Обновлено {hm(at)}</span>}
    </>
  );
}
