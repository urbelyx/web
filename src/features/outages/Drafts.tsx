import { outages, type Notice } from '../../api/outages';
import { errorText } from '../../api/errors';
import { useLoad } from '../../app/useLoad';
import { useSettled } from '../../ui/useSettled';
import { day } from './text';

// Сообщения СТЭК о плановых работах. Сами отключением не становятся: его регистрирует сотрудник.
export function Drafts({ canRegister, onPick }: { canRegister: boolean; onPick: (n: Notice) => void }) {
  const data = useLoad(outages.notices, 60_000);
  const list = (data.data ?? []).filter((n) => !n.outageId);
  const moving = useSettled(data.data ? 'list' : '', list.map((n) => n.id).join('|'));
  return (
    <>
      <p className="hint">Сообщения о плановых работах из СТЭК. Жителям пока ничего не отправляется.</p>
      {data.error != null && <div className="err" role="alert"><span>{errorText(data.error)}</span></div>}
      <table className={moving ? 'moving' : undefined}>
        <thead><tr><th style={{ width: 150 }}>Поступило</th><th>Дом</th><th>Что</th><th style={{ width: 150 }} /></tr></thead>
        <tbody>
          {list.map((n) => (
            <tr key={n.id}><td>{day(n.receivedAt)}</td><td><b>{n.addressText}</b></td><td><b>{n.title}</b>{n.text && <small title={n.text}>{n.text}</small>}</td><td>{canRegister && <button className="btn sm" onClick={() => onPick(n)}>Оформить</button>}</td></tr>
          ))}
          {!list.length && <tr><td colSpan={4}><div className="empty">{data.data ? <><b>Новых сообщений нет</b>Сюда попадут плановые работы из СТЭК.</> : 'Загрузка…'}</div></td></tr>}
        </tbody>
      </table>
    </>
  );
}
