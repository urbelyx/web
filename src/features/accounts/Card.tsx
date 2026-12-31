import { accountsApi, day, month, rub2, type AccountCard } from '../../api/accounts';
import { errorText } from '../../api/errors';
import { useLoad } from '../../app/useLoad';
import { flat } from '../tasks/format';

const KIND = { mobile: 'мобильный', landline: 'городской', other: '' } as const;
const LINK = { confirmed: 'привязан, житель видит долг в боте', pending: 'житель ждёт подтверждения сотрудника' } as const;
const STATUS: Record<string, string> = { new: 'новая', assigned: 'назначена', in_progress: 'в работе', done: 'выполнена', closed: 'закрыта', cancelled: 'отменена' };

/** Кому сумма не положена, видит «есть» и число месяцев. Текущее начисление ему не показано, поэтому просто «нет» было бы неправдой. */
function debtText({ debt: d, hidden }: AccountCard): string {
  const none = hidden?.includes('debt') ? 'просроченных месяцев нет' : 'нет';
  if (!d) return none;
  if (d.amount == null) return d.months > 0 ? `есть, не оплачено мес.: ${d.months}` : none;
  return d.amount > 0 ? `${rub2(d.amount)}, не оплачено мес.: ${d.months}` : 'нет';
}

function Money({ c }: { c: AccountCard }) {
  const r = c.receipt;
  const bill = r && [r.toPay != null && `к оплате ${rub2(r.toPay)}`, r.charged != null && `начислено ${rub2(r.charged)}`].filter(Boolean).join(', ');
  return <dl>
    {r && bill && <><dt>Квитанция</dt><dd>{month(r.period)}: {bill}</dd></>}
    <dt>Долг</dt><dd>{debtText(c)}
      {c.debt?.powerOffSince && <small className="t-late"> свет отключён с {day(c.debt.powerOffSince)}</small>}</dd>
  </dl>;
}

function Meters({ c }: { c: AccountCard }) {
  if (!c.meters.length) return null;
  return <div className="hist"><h3>Счётчики</h3>
    {c.meters.map((m) => <div key={m.id} className="line">
      <span>{m.service}{m.serialNumber ? ` №${m.serialNumber}` : ''}</span>
      <span className={m.overdue ? 't-late' : ''}>поверка {m.overdue ? 'просрочена' : 'до'} {day(m.nextVerificationOn)}</span>
      {m.lastReading && <small className="dim">последнее {m.lastReading.value} от {day(m.lastReading.readOn)}</small>}
    </div>)}
  </div>;
}

function Lists({ c }: { c: AccountCard }) {
  return <>
    {c.payments.length > 0 && <div className="hist"><h3>Оплаты</h3>
      {c.payments.map((p, i) => <div key={i} className="line"><span>{day(p.paidOn)}</span><span>{rub2(p.amount)}</span><small className="dim">{p.channel ?? ''}</small></div>)}</div>}
    {c.tasks.length > 0 && <div className="hist"><h3>Заявки по адресу</h3>
      {c.tasks.map((t) => <div key={t.id} className="line"><span>{t.number ? `№${t.number}` : '—'} {day(t.createdAt)}</span><span>{t.title}</span><small className="dim">{STATUS[t.status] ?? t.status}</small></div>)}</div>}
  </>;
}

// Карточка жителя: кто платит, как связаться, сколько должен, что со счётчиками. Открытие пишется в журнал ядром.
export function Card({ id, onHouse }: { id: string; onHouse: (houseId: string) => void }) {
  const card = useLoad(() => accountsApi.card(id));
  const c = card.data;
  if (card.error != null) return <div className="in"><div className="err" role="alert">{errorText(card.error)}</div></div>;
  if (!c) return <div className="in"><div className="empty">Загрузка…</div></div>;
  return (
    <div className="in">
      <div className="no"><b>Лицевой счёт {c.number}</b>{!c.active && ' · закрыт'}</div>
      <h2>{c.address}{c.premise ? `, ${flat(c.premise)}` : ''}</h2>
      <dl>
        <dt>Плательщик</dt><dd>{c.payerName ?? '—'}{c.payerDeceased && <small className="t-late"> умер по данным учётной системы</small>}</dd>
        <dt>Телефоны</dt><dd>{c.phones.length ? c.phones.map((p) => <div key={p.number}><a className="tel" href={`tel:+${p.number.replace(/\D/g, '')}`}>{p.number}</a> <small className="dim">{KIND[p.kind]}</small></div>) : '—'}</dd>
        <dt>Участок</dt><dd>{c.serviceName ?? '—'}</dd>
        {(c.entrance || c.floor) && <><dt>Подъезд, этаж</dt><dd>{[c.entrance, c.floor].filter(Boolean).join(', ')}</dd></>}
        <dt>Бот</dt><dd>{c.botLink ? LINK[c.botLink] : 'не привязан'}</dd>
      </dl>
      <Money c={c} />
      <Meters c={c} />
      <Lists c={c} />
      <p className="dim small">Данные учётной системы{c.dataAt ? ` на ${new Date(c.dataAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}.
        {c.houseId && <> <button className="lnk" onClick={() => onHouse(c.houseId!)}>Карточка дома</button></>}</p>
    </div>
  );
}
