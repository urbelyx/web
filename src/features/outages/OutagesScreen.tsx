import { useState } from 'react';
import { admin } from '../../api/admin';
import { errorText } from '../../api/errors';
import { outages, type Notice, type Outage, type OutageView } from '../../api/outages';
import type { Can } from '../../app/rights';
import { useLoad } from '../../app/useLoad';
import { Toast, useToast } from '../../ui/Toast';
import { Drafts } from './Drafts';
import { OutageCard } from './OutageCard';
import { OutageForm } from './OutageForm';
import type { Picked } from './Places';
import { Powers } from './Powers';
import { byHouse, day, KIND, RESOURCE, stateOf } from './text';

type Tab = OutageView | 'drafts' | 'powers';
const TABS: [OutageView, string][] = [['active', 'Действуют'], ['pending', 'Ждут подтверждения'], ['planned', 'Запланированы'], ['finished', 'Завершены']];
type Side = { mode: 'new'; notice?: Notice } | { mode: 'edit'; o: Outage } | { mode: 'card'; o: Outage; add: Picked[] } | null;

function Row({ o, on, onPick }: { o: Outage; on: boolean; onPick: () => void }) {
  const [text, cls] = stateOf(o);
  const homes = byHouse(o.places);
  const parts = homes[0]?.places.some((p) => p.part !== 'house') ? 'часть дома' : 'весь дом';
  return (
    <tr className={`${on ? 'on' : ''} ${o.overdue ? 'emg' : ''}`} onClick={onPick}>
      <td><button className="rowlnk" onClick={onPick}>{RESOURCE[o.resource]}</button><small title={o.reason}>{o.reason}</small></td>
      <td><b title={homes.map((h) => h.address).join('; ')}>{homes[0]?.address}{homes.length > 1 && ` и ещё ${homes.length - 1}`}</b><small>{homes.length > 1 ? `домов: ${homes.length}` : parts} · {o.serviceName}</small></td>
      <td className="mid" style={{ width: 170 }}>{KIND[o.kind]}<small>с {day(o.actualStartAt ?? o.plannedStartAt)}</small></td>
      <td style={{ width: 142 }}><span className={o.overdue ? 't-late' : ''}>{o.actualEndAt ? day(o.actualEndAt) : (day(o.plannedEndAt) ?? <span className="dim">неизвестен</span>)}</span></td>
      <td style={{ width: 160 }}><span className={`badge ${cls}`}>{text}</span>{o.reports.check > 0 && <small className="need">ждут проверки: {o.reports.check}</small>}</td>
    </tr>
  );
}

function List({ view, items, sel, more, onPick, onMore }: { view: OutageView; items: Outage[] | null; sel: string | null; more: boolean; onPick: (o: Outage) => void; onMore: () => void }) {
  return (
    <>
      <table>
        <thead><tr><th style={{ width: '32%' }}>Что отключено</th><th>Где</th><th className="mid" style={{ width: 170 }}>Вид и начало</th><th style={{ width: 142 }}>{view === 'finished' ? 'Дали' : 'Срок'}</th><th style={{ width: 160 }}>Состояние</th></tr></thead>
        <tbody>
          {items?.map((o) => <Row key={o.id} o={o} on={o.id === sel} onPick={() => onPick(o)} />)}
          {!items?.length && <tr><td colSpan={5}><div className="empty">{items ? <b>Отключений нет</b> : 'Загрузка…'}</div></td></tr>}
        </tbody>
      </table>
      {more && <button className="btn sm" onClick={onMore}>Показать ещё</button>}
    </>
  );
}

/** Список вкладки: первая страница обновляется сама, «Показать ещё» добавляет страницы до смены вкладки. */
function useOutages(view: OutageView, enabled: boolean) {
  const [pages, setPages] = useState(1);
  const data = useLoad(async () => {
    const items: Outage[] = [];
    let page = await outages.list(view);
    for (let i = 1; ; i++) {
      items.push(...page.items);
      if (i >= pages || !page.nextCursor) break;
      page = await outages.list(view, page.nextCursor);
    }
    return { view, items, counts: page.counts, more: page.nextCursor !== null };
  }, 30_000, enabled);
  return { data, setPages };
}

function Board({ view, can, side, setSide, onCounts, say }: { view: OutageView; can: Can; side: Side; setSide: (s: Side) => void; onCounts: () => void; say: (t: string) => void }) {
  const { data, setPages } = useOutages(view, true);
  const sel = side?.mode === 'card' ? side.o.id : null;
  const more = () => { setPages((n) => n + 1); setTimeout(() => void data.reload(), 0); };
  const refresh = async (id: string) => {
    void data.reload();
    onCounts();
    try { setSide({ mode: 'card', o: await outages.get(id), add: [] }); } catch { setSide(null); }
  };
  const done = (o: Outage | null, text: string) => {
    say(text);
    if (o) { setSide({ mode: 'card', o, add: [] }); void data.reload(); onCounts(); } else if (side?.mode === 'card') void refresh(side.o.id);
  };
  return (
    <>
      <div className="mainc">
        <div className="box">
          {data.error != null && <div className="err" role="alert"><span>{errorText(data.error)}</span></div>}
          <List view={view} items={data.data?.items ?? null} sel={sel} more={data.data?.more ?? false} onPick={(o) => setSide({ mode: 'card', o, add: [] })} onMore={more} />
        </div>
      </div>
      {side?.mode === 'card' && <OutageCard key={side.o.id} o={side.o} can={can} add={side.add} onClose={() => setSide(null)} onDone={done} onStale={() => { say('Запись только что изменил другой сотрудник. Проверьте и повторите.'); void refresh(side.o.id); }} onEdit={() => setSide({ mode: 'edit', o: side.o })} />}
    </>
  );
}

// «Отключения»: единый реестр. Регистрируют, подтверждают и завершают те, кому это назначено; остальные смотрят.
export function OutagesScreen({ can }: { can: Can }) {
  const view = can('outages.view');
  const [tab, setTab] = useState<Tab>(view ? 'active' : 'powers');
  const [side, setSide] = useState<Side>(null);
  const toast = useToast();
  const counts = useLoad(async () => (await outages.list('active')).counts, 30_000, view);
  const services = useLoad(admin.services, 0, can('services.view'));
  const go = (t: Tab) => { setTab(t); setSide(null); };
  const c = counts.data;
  const num: Partial<Record<Tab, number>> = { active: c?.active, pending: c?.pending, planned: c?.planned };
  const saved = (o: Outage, text: string) => { toast.say(text); setTab(o.state === 'draft' ? 'pending' : tab); setSide({ mode: 'card', o, add: [] }); void counts.reload(); };
  return (
    <div className="body">
      <div className="top"><h1 className="title">Отключения</h1><div className="r">{can('outages.register') && <button className="btn main sm" onClick={() => setSide({ mode: 'new' })}>Новое отключение</button>}</div></div>
      <div className="tabs bar" role="tablist">
        {view && TABS.map(([k, t]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => go(k)}>{t}{!!num[k] && <i className={k === 'active' && c?.overdue ? 'hot' : ''}>{num[k]}</i>}</button>)}
        {can('tasks.view') && <button role="tab" aria-selected={tab === 'drafts'} className={tab === 'drafts' ? 'on' : ''} onClick={() => go('drafts')}>Из СТЭК</button>}
        {can('standins.manage') && <button role="tab" aria-selected={tab === 'powers'} className={tab === 'powers' ? 'on' : ''} onClick={() => go('powers')}>Полномочия</button>}
      </div>
      <div className="content">
        {tab === 'drafts' ? <div className="mainc"><div className="box"><Drafts canRegister={can('outages.register')} onPick={(notice) => setSide({ mode: 'new', notice })} /></div></div>
          : tab === 'powers' ? <div className="mainc"><div className="box"><Powers onDone={toast.say} /></div></div>
            : <Board key={tab} view={tab} can={can} side={side} setSide={setSide} onCounts={() => void counts.reload()} say={toast.say} />}
        {(side?.mode === 'new' || side?.mode === 'edit') && (
          <OutageForm key={side.mode === 'edit' ? side.o.id : (side.notice?.id ?? 'new')} edit={side.mode === 'edit' ? side.o : undefined} notice={side.mode === 'new' ? side.notice : undefined} services={services.data ?? []}
            onClose={() => setSide(side.mode === 'edit' ? { mode: 'card', o: side.o, add: [] } : null)} onDone={saved} onExisting={(o, add) => { setTab(o.state === 'draft' ? 'pending' : o.active ? 'active' : 'planned'); setSide({ mode: 'card', o, add }); }} />
        )}
      </div>
      <Toast t={toast} onOpen={() => undefined} />
    </div>
  );
}
