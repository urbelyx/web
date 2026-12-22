import { debts, months, PAGE, rub, type HouseQuery, type PremiseQuery } from '../../api/debts';
import { errorText } from '../../api/errors';
import { useLoad } from '../../app/useLoad';
import { flat } from '../tasks/format';

function Pager({ offset, total, onGo }: { offset: number; total: number; onGo: (o: number) => void }) {
  if (total <= PAGE) return null;
  return (
    <div className="pager">
      <span>{offset + 1}–{Math.min(offset + PAGE, total)} из {total}</span>
      <span className="pp">
        <button disabled={offset === 0} onClick={() => onGo(Math.max(0, offset - PAGE))} title="Назад">‹</button>
        <button disabled={offset + PAGE >= total} onClick={() => onGo(offset + PAGE)} title="Дальше">›</button>
      </span>
    </div>
  );
}

export function Houses({ q, onGo, onHouse }: { q: HouseQuery; onGo: (o: number) => void; onHouse: (id: string, address: string) => void }) {
  const data = useLoad(() => debts.houses(q));
  const d = data.data;
  return <>
    {data.error != null && <div className="err" role="alert">{errorText(data.error)}</div>}
    <table>
      <thead><tr><th>Дом</th><th style={{ width: 150 }}>Участок</th><th className="num" style={{ width: 110 }}>Должников</th><th className="num" style={{ width: 150 }}>Сумма</th><th className="num" style={{ width: 170 }}>Дольше всех</th></tr></thead>
      <tbody>{!d ? <tr><td colSpan={5}><div className="empty">Загрузка…</div></td></tr> : !d.items.length ? <tr><td colSpan={5}><div className="empty"><b>Должников нет</b></div></td></tr>
        : d.items.map((h) => (
          <tr key={h.houseId} className="click" onClick={() => onHouse(h.houseId, h.address)}>
            <td><b>{h.address}</b>{h.longDebtors > 0 && <small>{h.longDebtors} — год и дольше</small>}</td>
            <td>{h.serviceName ?? <span className="gap">не за участком</span>}</td><td className="num">{h.debtors}</td><td className="num">{rub(h.amount)}</td>
            <td className="num">{h.maxMonths != null ? months(h.maxMonths) : '—'}</td>
          </tr>))}</tbody>
    </table>
    {d && <Pager offset={q.offset} total={d.total} onGo={onGo} />}
  </>;
}

export function Premises({ q, onGo }: { q: PremiseQuery; onGo: (o: number) => void }) {
  const data = useLoad(() => debts.premises(q));
  const d = data.data;
  return <>
    {data.error != null && <div className="err" role="alert">{errorText(data.error)}</div>}
    <table>
      <thead><tr><th>Адрес</th><th style={{ width: 150 }}>Участок</th><th className="num" style={{ width: 150 }}>Сумма</th><th className="num" style={{ width: 150 }}>Просрочка</th><th style={{ width: 160 }}>Свет</th></tr></thead>
      <tbody>{!d ? <tr><td colSpan={5}><div className="empty">Загрузка…</div></td></tr> : !d.items.length ? <tr><td colSpan={5}><div className="empty"><b>Никого не нашли</b></div></td></tr>
        : d.items.map((p, i) => (
          <tr key={`${p.houseId ?? ''}:${p.premise ?? ''}:${i}`}>
            <td><b>{p.address || 'дом не найден'}{p.premise ? `, ${flat(p.premise)}` : ''}</b></td><td>{p.serviceName ?? '—'}</td>
            <td className="num">{rub(p.amount)}</td><td className="num">{months(p.months)}</td>
            <td>{p.powerOffSince ? `отключён с ${new Date(p.powerOffSince).toLocaleDateString('ru-RU')}` : '—'}</td>
          </tr>))}</tbody>
    </table>
    {d && <Pager offset={q.offset} total={d.total} onGo={onGo} />}
  </>;
}
