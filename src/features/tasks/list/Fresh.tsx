import { loadConnections } from '../../../api/load';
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

const BOT = 'messenger';
/** Столько бот не приходил за сообщениями — значит, пропал он сам, и время известно. На связи, но жителей не слышит — времени нет. */
const BOT_GONE_MS = 5 * 60_000;

/**
 * Свежесть данных: когда обновился список, доходят ли звонки из СТЭК и сообщения жителей из MAX. Программа СТЭК может быть на связи, а звонки —
 * стоять, поэтому время — последнего принятого чтения звонков. Последний звонок показываем всегда: если СТЭК отдаёт старые данные, заметит
 * только человек. О боте жителей молчим, пока он в порядке.
 */
export function Fresh({ at, calls, now }: { at: number | null; calls: Task[] | null; now: number }) {
  const links = useLoad(loadConnections, 60_000).data ?? [];
  const stek = links.filter((x) => x.connector !== BOT);
  const a = stek.find((x) => x.connector === 'accounting') ?? stek[0];
  const bot = links.find((x) => x.connector === BOT);
  const botSeen = bot?.lastHeartbeatAt && now - Date.parse(bot.lastHeartbeatAt) > BOT_GONE_MS ? bot.lastHeartbeatAt : null;
  const read = a?.streams.find((s) => s.stream === 'calls')?.lastReadAt ?? a?.lastHeartbeatAt;
  // Начальник участка видит только свои заявки: последний звонок в чужое ЖЭУ ему не показан, и время сбивало бы с толку.
  const last = calls && lastCall(calls);
  return (
    <>
      <span className="links">
        {a && (a.stale
          ? <span className="stek stale" role="status" title="Новые звонки пока смотрите в самой СТЭК. Сюда они придут, когда связь восстановят">Звонки из СТЭК не приходят{read ? ` ${since(read, now)}` : ''}</span>
          : <span className="stek" title={read ? `Звонки прочитаны: ${when(read, now)}` : undefined}>СТЭК на связи{last ? `, последний звонок ${when(last, now)}` : ''}</span>)}
        {bot?.stale && <span className="stek stale" role="status" title="Жители пишут, но заявок из MAX не будет, пока связь не восстановят. Сообщите администратору">Сообщения из MAX не приходят{botSeen ? ` ${since(botSeen, now)}` : ''}</span>}
      </span>
      {at && <span className="stek" title="Список обновляется сам каждые 20 секунд">Обновлено {hm(at)}</span>}
    </>
  );
}
