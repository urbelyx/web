import { useEffect, useState } from 'react';
import { accountsApi, PAGE, type AccountRef } from '../../api/accounts';
import { errorText } from '../../api/errors';
import type { Can } from '../../app/rights';
import { Icon } from '../../ui/icons';
import { Card } from './Card';
import { House } from './House';
import { Links } from './Links';
import { Readings } from './Readings';
import { flat } from '../tasks/format';

type Found = { items: AccountRef[]; total: number };

function useSearch(q: string, offset: number) {
  const [res, setRes] = useState<{ data: Found | null; error: unknown }>({ data: null, error: null });
  const text = q.trim();
  useEffect(() => {
    if (text.length < 2) return;
    let live = true;
    const t = setTimeout(() => accountsApi.find(text, offset).then((data) => live && setRes({ data, error: null }), (error) => live && setRes({ data: null, error })), 300);
    return () => { live = false; clearTimeout(t); };
  }, [text, offset]);
  return text.length < 2 ? { data: null, error: null } : res;
}

function Results({ r, sel, onPick, offset, onGo }: { r: Found; sel: string | null; onPick: (id: string) => void; offset: number; onGo: (o: number) => void }) {
  return <>
    <table>
      <thead><tr><th>Адрес</th><th style={{ width: 140 }}>Лицевой счёт</th></tr></thead>
      <tbody>{!r.items.length ? <tr><td colSpan={2}><div className="empty"><b>Не нашли</b>Проверьте номер счёта или напишите «улица дом кв N».</div></td></tr>
        : r.items.map((a) => (
          <tr key={a.id} className={`click ${sel === a.id ? 'sel' : ''}`} onClick={() => onPick(a.id)}>
            <td><b>{a.address || 'дом не найден'}{a.premise ? `, ${flat(a.premise)}` : ''}</b>{!a.active && <small>счёт закрыт</small>}</td>
            <td className="num">{a.number}</td>
          </tr>))}</tbody>
    </table>
    {r.total > PAGE && <div className="pager"><span>{offset + 1}–{Math.min(offset + PAGE, r.total)} из {r.total}</span>
      <span className="pp"><button disabled={offset === 0} onClick={() => onGo(offset - PAGE)} title="Назад">‹</button>
        <button disabled={offset + PAGE >= r.total} onClick={() => onGo(offset + PAGE)} title="Дальше">›</button></span></div>}
  </>;
}

// «Жители»: найти лицевой счёт по номеру или адресу, открыть карточку жителя и дома; привязки из бота (accounts.confirm).
export function AccountsScreen({ can }: { can: Can }) {
  const [q, setQ] = useState('');
  const [offset, setOffset] = useState(0);
  const [sel, setSel] = useState<string | null>(null);
  const [house, setHouse] = useState<string | null>(null);
  const [tab, setTab] = useState<'find' | 'links' | 'readings'>('find');
  const found = useSearch(q, offset);
  const open = (id: string) => { setSel(id); setHouse(null); };
  const close = () => { setSel(null); setHouse(null); };
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSel(null); setHouse(null); } };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  return (
    <div className="body">
      <div className="top">
        <label className="search"><Icon name="search" /><input placeholder="Номер лицевого счёта или «ленина 5 кв 12»" aria-label="Найти лицевой счёт" value={q}
          onChange={(e) => { setQ(e.target.value); setOffset(0); setTab('find'); }} /></label>
        {(can('accounts.confirm') || can('readings.manage')) && <div className="tabs" role="tablist" aria-label="Раздел">
          <button role="tab" aria-selected={tab === 'find'} className={tab === 'find' ? 'on' : ''} onClick={() => setTab('find')}>Поиск</button>
          {can('accounts.confirm') && <button role="tab" aria-selected={tab === 'links'} className={tab === 'links' ? 'on' : ''} onClick={() => setTab('links')}>Привязки из бота</button>}
          {can('readings.manage') && <button role="tab" aria-selected={tab === 'readings'} className={tab === 'readings' ? 'on' : ''} onClick={() => setTab('readings')}>Показания</button>}</div>}
      </div>
      <div className="content">
        <div className="mainc">
          {tab === 'links' ? <Links onOpen={open} /> : tab === 'readings' ? <Readings onOpen={open} /> : <div className="box">
            {found.error != null && <div className="err" role="alert">{errorText(found.error)}</div>}
            {found.data ? <Results r={found.data} sel={sel} onPick={open} offset={offset} onGo={setOffset} />
              : <div className="empty"><b>Найдите лицевой счёт</b>Номер из квитанции или адрес с квартирой.</div>}
          </div>}
        </div>
        <div className={`shade ${sel ? 'open' : ''}`} onClick={close} />
        <aside className={`card ${sel ? 'open' : ''}`} aria-label="Карточка жителя">
          {sel && <button className="x" onClick={close} title="Закрыть">×</button>}
          {!sel ? <div className="in"><div className="empty"><b>Счёт не выбран</b>Выберите строку в списке.</div></div>
            : house ? <House id={house} onBack={() => setHouse(null)} /> : <Card key={sel} id={sel} onHouse={setHouse} />}
        </aside>
      </div>
    </div>
  );
}
