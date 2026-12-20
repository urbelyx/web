import { houses } from '../../api/admin';
import { errorText } from '../../api/errors';
import { useLoad } from '../../app/useLoad';

const when = (iso: string) => new Date(iso).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

// «Оповещения»: плановые работы и отключения по домам. Пока только черновики — жителям ничего не отправляется (решение 11.12).
export function NoticesScreen() {
  const data = useLoad(houses.notices, 60_000);
  const list = data.data ?? [];
  return (
    <div className="body">
      <div className="content">
        <div className="mainc">
          {data.error != null && <div className="err" role="alert"><span>{errorText(data.error)}</span></div>}
          <div className="box">
            <h1 className="h">Оповещения{data.data && <span className="dim"> · {list.length}</span>}</h1>
            <p className="hint">Черновики по обращениям о плановых работах и отключениях. Жителям пока ничего не отправляется.</p>
            <table>
              <thead><tr><th style={{ width: 150 }}>Поступило</th><th>Дом</th><th>Что</th><th style={{ width: 150 }}>До</th></tr></thead>
              <tbody>
                {!data.data ? <tr><td colSpan={4}><div className="empty">Загрузка…</div></td></tr>
                  : list.length ? list.map((n) => (
                    <tr key={n.id}><td>{when(n.receivedAt)}</td><td><b>{n.addressText}</b></td><td><b>{n.title}</b>{n.text && <small title={n.text}>{n.text}</small>}</td><td>{n.untilAt ? when(n.untilAt) : <span className="dim">—</span>}</td></tr>
                  )) : <tr><td colSpan={4}><div className="empty"><b>Черновиков нет</b>Сюда попадут обращения о плановых работах и отключениях.</div></td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
