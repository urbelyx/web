import { debts, months, PAGE, rub, type HouseQuery, type PremiseQuery } from '../../api/debts';
import { errorText } from '../../api/errors';
import { useLoad } from '../../app/useLoad';
import { useState } from 'react';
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

const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('ru-RU') : '—');

/** Подъезд и этаж — из карточки помещения, по нажатию на строку. */
function More({ id }: { id: string }) {
  const card = useLoad(() => debts.premise(id));
  const c = card.data;
  return (
    <tr className="more"><td colSpan={6}>
      {card.error != null ? errorText(card.error) : !c ? 'Загрузка…'
        : [c.entrance && `подъезд ${c.entrance}`, c.floor && `этаж ${c.floor}`, c.period && `долг на ${c.period.split('-').reverse().join('.')}`].filter(Boolean).join(' · ') || 'Подъезд и этаж не указаны'}
    </td></tr>
  );
}

export function Premises({ q, onGo }: { q: PremiseQuery; onGo: (o: number) => void }) {
  const data = useLoad(() => debts.premises(q));
  const [open, setOpen] = useState<string | null>(null);
  const d = data.data;
  return <>
    {data.error != null && <div className="err" role="alert">{errorText(data.error)}</div>}
    <table>
      <thead><tr><th>Адрес</th><th style={{ width: 150 }}>Участок</th><th className="num" style={{ width: 140 }}>Сумма</th><th className="num" style={{ width: 130 }}>Просрочка</th><th style={{ width: 130 }}>В реестре с</th><th style={{ width: 150 }}>Свет</th></tr></thead>
      <tbody>{!d ? <tr><td colSpan={6}><div className="empty">Загрузка…</div></td></tr> : !d.items.length ? <tr><td colSpan={6}><div className="empty"><b>Никого не нашли</b></div></td></tr>
        : d.items.flatMap((p, i) => {
          const key = p.id ?? `${p.houseId ?? ''}:${p.premise ?? ''}:${i}`;
          const row = (
            <tr key={key} className={p.id ? 'click' : ''} onClick={() => p.id && setOpen(open === p.id ? null : p.id)}>
              <td><b>{p.address || 'дом не найден'}{p.premise ? `, ${flat(p.premise)}` : ''}</b></td><td>{p.serviceName ?? '—'}</td>
              <td className="num">{rub(p.amount)}</td><td className="num">{p.months ? months(p.months) : '—'}</td><td>{day(p.firstSeenAt)}</td>
              <td>{p.powerOffSince ? `отключён с ${day(p.powerOffSince)}` : '—'}</td>
            </tr>
          );
          return open && p.id === open ? [row, <More key={`${key}:more`} id={open} />] : [row];
        })}</tbody>
    </table>
    {d && <Pager offset={q.offset} total={d.total} onGo={onGo} />}
  </>;
}
