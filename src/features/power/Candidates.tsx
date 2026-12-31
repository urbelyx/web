import { useState } from 'react';
import { months, rub } from '../../api/debts';
import { errorText } from '../../api/errors';
import { day, METHOD, PAGE, power, type NoticeMethod, type PowerCandidate, type PowerKind } from '../../api/power';
import { useLoad } from '../../app/useLoad';
import { useRun } from '../tasks/actions/useRun';
import { flat } from '../tasks/format';

const today = () => new Date().toISOString().slice(0, 10);
const plus20 = (d: string) => { const x = new Date(`${d}T00:00:00`); x.setDate(x.getDate() + 20); return x.toLocaleDateString('ru-RU'); };

// Отключение: по закону свет можно отключить через 20 дней после того, как должнику вручили уведомление.
function Issue({ c, kind, onDone }: { c: PowerCandidate; kind: PowerKind; onDone: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const [on, setOn] = useState('');
  const [method, setMethod] = useState<NoticeMethod>('hand');
  const r = useRun();
  if (c.openTaskNumber) return <span className="dim">уже выдана №{c.openTaskNumber}</span>;
  if (!open) return <button className="btn sm" onClick={() => setOpen(true)}>Выдать заявку…</button>;
  const go = () => r.run(async (key) => {
    const t = await power.create({ kind, accountId: c.accountId, ...(kind === 'cutoff' && { noticeDeliveredOn: on, noticeMethod: method }) }, key);
    onDone(`Заявка №${t.number} отдана в ${c.serviceName ?? 'службу дома'}`);
  }, () => setOpen(false));
  return (
    <div className="issue">
      {kind === 'cutoff' && <>
        <label>Когда вручили уведомление<input type="date" max={today()} value={on} onChange={(e) => setOn(e.target.value)} /></label>
        <label>Как<select value={method} onChange={(e) => setMethod(e.target.value as NoticeMethod)}>{Object.entries(METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        {on && <small className="dim">Отключать можно с {plus20(on)}.</small>}
      </>}
      {kind === 'restore' && <small className="dim">Электромонтёр ЖЭУ получит заявку подключить свет, срок 2 дня.</small>}
      {r.error && <small className="t-late" role="alert">{r.error}</small>}
      <span className="row2">
        <button className="btn sm main" disabled={r.busy || (kind === 'cutoff' && !on)} onClick={() => void go()}>Выдать</button>
        <button className="btn sm" onClick={() => setOpen(false)}>Отмена</button>
      </span>
    </div>
  );
}

export function Candidates({ kind, serviceId, offset, onGo, onDone }: { kind: PowerKind; serviceId: string; offset: number; onGo: (o: number) => void; onDone: (t: string) => void }) {
  const data = useLoad(() => power.candidates(kind, serviceId, offset));
  const d = data.data;
  const done = (t: string) => { onDone(t); void data.reload(); };
  return <>
    <p className="dim pad0">{kind === 'cutoff' ? 'Долг от 3 месяцев, свет ещё не отключён.' : 'Свет отключён, а долга за прошлые месяцы уже нет.'}</p>
    {data.error != null && <div className="err" role="alert">{errorText(data.error)}</div>}
    <table>
      <thead><tr><th>Адрес</th><th style={{ width: 130 }}>Участок</th><th className="num" style={{ width: 130 }}>Долг</th><th className="num" style={{ width: 120 }}>Не платит</th><th style={{ width: 300 }}>Заявка</th></tr></thead>
      <tbody>{!d ? <tr><td colSpan={5}><div className="empty">Загрузка…</div></td></tr> : !d.items.length ? <tr><td colSpan={5}><div className="empty"><b>Никого нет</b></div></td></tr>
        : d.items.map((c) => (
          <tr key={c.accountId}>
            <td><b>{c.address || 'дом не найден'}{c.premise ? `, ${flat(c.premise)}` : ''}</b>{c.powerOffSince && <small>свет отключён с {day(c.powerOffSince)}</small>}</td>
            <td>{c.serviceName ?? <span className="gap">не за участком</span>}</td><td className="num">{c.amount == null ? 'есть' : rub(c.amount)}</td><td className="num">{months(c.months)}</td>
            <td><Issue c={c} kind={kind} onDone={done} /></td>
          </tr>))}</tbody>
    </table>
    {d && d.total > PAGE && (
      <div className="pager"><span>{offset + 1}–{Math.min(offset + PAGE, d.total)} из {d.total}</span>
        <span className="pp"><button disabled={!offset} onClick={() => onGo(offset - PAGE)}>‹</button><button disabled={offset + PAGE >= d.total} onClick={() => onGo(offset + PAGE)}>›</button></span></div>
    )}
  </>;
}
