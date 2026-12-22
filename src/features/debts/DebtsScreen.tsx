import { useEffect, useRef, useState } from 'react';
import { admin } from '../../api/admin';
import { debts } from '../../api/debts';
import { errorText } from '../../api/errors';
import { useLoad } from '../../app/useLoad';
import { Icon } from '../../ui/icons';
import { Houses, Premises } from './Lists';
import { Summary } from './Summary';

const MONTHS = [1, 2, 3, 6, 12];
type House = { id: string; address: string };
type Tab = 'houses' | 'premises' | 'new' | 'off';
const TABS: [Tab, string][] = [['houses', 'Дома'], ['premises', 'Квартиры'], ['new', 'Новые за неделю'], ['off', 'Свет отключён']];

function Top({ q, setQ, min, setMin, svc, setSvc }: { q: string; setQ: (v: string) => void; min: number; setMin: (v: number) => void; svc: string; setSvc: (v: string) => void }) {
  const services = useLoad(admin.services);
  return (
    <div className="top">
      <label className="search"><Icon name="search" /><input placeholder="Улица, дом или «ленина 5 кв 12»" aria-label="Найти адрес" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <label className="lab">Должник — не платит от
        <select className="sel" value={min} onChange={(e) => setMin(+e.target.value)}>{MONTHS.map((m) => <option key={m} value={m}>{m} мес.</option>)}</select></label>
      <select className="sel" aria-label="Участок" value={svc} onChange={(e) => setSvc(e.target.value)}>
        <option value="">Все участки</option>
        {services.data?.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
      </select>
    </div>
  );
}

// «Должники» (директор, debts.view): сводка, дома с должниками, квартиры. Только смотреть; ФИО и счетов здесь нет.
export function DebtsScreen() {
  const [min, setMin] = useState(2);
  const [q, setQ] = useState('');
  const [svc, setSvc] = useState('');
  const [tab, setTab] = useState<Tab>('houses');
  const [house, setHouse] = useState<House | null>(null);
  const [offset, setOffset] = useState(0);
  const sum = useLoad(() => debts.summary(min));
  const first = useRef(true);
  const { reload } = sum;
  useEffect(() => { if (first.current) { first.current = false; return; } void reload(); }, [min, reload]);
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setOffset(0); };
  const hq = { minMonths: min, q: q.trim(), serviceId: svc, sort: 'amount' as const, offset };
  const pq = { minMonths: min, q: q.trim(), houseId: house?.id, serviceId: svc, offset,
    ...(tab === 'new' ? { newDays: 7, sort: 'seen' as const } : tab === 'off' ? { power: 'off' as const, sort: 'address' as const } : { sort: 'amount' as const }) };
  const pick = (t: Tab) => { setTab(t); setOffset(0); };
  return (
    <div className="body">
      <Top q={q} setQ={reset(setQ)} min={min} setMin={reset(setMin)} svc={svc} setSvc={reset(setSvc)} />
      <div className="content">
        <div className="mainc wide">
          {sum.error != null && <div className="err" role="alert">{errorText(sum.error)}</div>}
          {sum.data && !sum.data.period && <div className="box pad"><b>Долги ещё не приходили из учётной системы.</b></div>}
          {sum.data?.period && <>
            <p className="dim">Долги на {sum.data.period.split('-').reverse().join('.')}{sum.data.readAt ? `, прочитаны ${new Date(sum.data.readAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}.</p>
            <Summary s={sum.data} onService={(id) => { setSvc(id); setTab('houses'); setOffset(0); }} />
            <div className="box">
              <div className="tabs" role="tablist" aria-label="Должники">
                {TABS.map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => pick(k)}>{t}</button>)}
                {tab !== 'houses' && house && <span className="chip">{house.address} <button className="lnk" onClick={() => { setHouse(null); setOffset(0); }}>× все дома</button></span>}
              </div>
              {tab === 'houses' ? <Houses key={JSON.stringify(hq)} q={hq} onGo={setOffset} onHouse={(id, address) => { setHouse({ id, address }); setTab('premises'); setOffset(0); }} />
                : <Premises key={JSON.stringify(pq)} q={pq} onGo={setOffset} />}
            </div>
          </>}
        </div>
      </div>
    </div>
  );
}
