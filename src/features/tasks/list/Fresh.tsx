import { loadStekStatus } from '../../../api/load';
import { useLoad } from '../../../app/useLoad';

const hm = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

// Свежесть данных: когда обновился список и на связи ли СТЭК (звонки приходят оттуда).
export function Fresh({ at }: { at: number | null }) {
  const stek = useLoad(loadStekStatus, 60_000);
  const a = stek.data?.find((x) => x.connector === 'accounting') ?? stek.data?.[0];
  return (
    <>
      {a && (a.stale
        ? <span className="stek stale" role="status">СТЭК не отвечает{a.lastHeartbeatAt ? ` с ${hm(a.lastHeartbeatAt)}` : ''}: новые звонки не приходят</span>
        : <span className="stek" title={a.lastHeartbeatAt ? `Последняя связь ${hm(a.lastHeartbeatAt)}` : undefined}>СТЭК на связи</span>)}
      {at && <span className="stek" title="Список обновляется сам каждые 20 секунд">Обновлено {hm(new Date(at).toISOString())}</span>}
    </>
  );
}
