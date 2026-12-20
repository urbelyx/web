import { accounts, fromMonths, months, rub, type DebtSummary } from '../../api/debts';

const bucket = (from: number, to?: number | null) => (to == null ? `${months(from)} и больше` : from === to ? (from === 0 ? 'текущий месяц' : months(from)) : `${from}–${months(to)}`);

// Сводка сверху: сколько должников и на какую сумму, по месяцам просрочки и по участкам.
export function Summary({ s, onService }: { s: DebtSummary; onService: (id: string) => void }) {
  return (
    <div className="box pad debtsum">
      <div className="tiles">
        <div><span>Должники ({fromMonths(s.minMonths)})</span><b>{rub(s.debtors.amount)}</b><small>{accounts(s.debtors.accounts)}</small></div>
        <div><span>Весь долг, с текущим месяцем</span><b>{rub(s.allDebt.amount)}</b><small>{accounts(s.allDebt.accounts)}</small></div>
        <div><span>Переплата</span><b>{rub(s.overpaid.amount)}</b><small>{accounts(s.overpaid.accounts)}</small></div>
        {s.withoutHouse.accounts > 0 && <div><span>Дом не найден в реестре</span><b>{rub(s.withoutHouse.amount)}</b><small>{accounts(s.withoutHouse.accounts)}</small></div>}
      </div>
      <div className="two">
        <table>
          <thead><tr><th>Просрочка</th><th className="num">Счетов</th><th className="num">Сумма</th></tr></thead>
          <tbody>{s.byMonths.map((b) => <tr key={b.fromMonths}><td>{bucket(b.fromMonths, b.toMonths)}</td><td className="num">{b.accounts}</td><td className="num">{rub(b.amount)}</td></tr>)}</tbody>
        </table>
        <table>
          <thead><tr><th>Участок</th><th className="num">Домов</th><th className="num">Должников</th><th className="num">Сумма</th></tr></thead>
          <tbody>{s.byService.map((x) => (
            <tr key={x.serviceId ?? 'none'} onClick={() => x.serviceId && onService(x.serviceId)} className={x.serviceId ? 'click' : ''}>
              <td>{x.serviceName ?? <span className="gap">дом не за участком</span>}</td><td className="num">{x.houses}</td><td className="num">{x.accounts}</td><td className="num">{rub(x.amount)}</td>
            </tr>))}</tbody>
        </table>
      </div>
    </div>
  );
}
