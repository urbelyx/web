import { useEffect, useState } from 'react';
import { admin, houses, type HouseRef } from '../../api/admin';
import { errorText } from '../../api/errors';
import type { Service } from '../../api/types';
import { useLoad } from '../../app/useLoad';
import { Icon } from '../../ui/icons';
import { Toast, useToast } from '../../ui/Toast';
import { useRun } from '../tasks/actions/useRun';
import { HouseChats } from './HouseChats';

type Link = { houseId: string; serviceId: string };

async function loadBase() {
  const [services, links] = await Promise.all([admin.services(), houses.links()]);
  return { services: services.filter((s) => !s.isDefault), links };
}

function Row({ h, links, services, onSaved }: { h: HouseRef; links: Link[]; services: Service[]; onSaved: (t: string) => void }) {
  const now = links.find((l) => l.houseId === h.id)?.serviceId ?? '';
  const [svc, setSvc] = useState(now);
  const r = useRun();
  // Ядро принимает распределение целиком: меняем одну строку в полном списке.
  const save = () => r.run(() => houses.setLinks([...links.filter((l) => l.houseId !== h.id), ...(svc ? [{ houseId: h.id, serviceId: svc }] : [])]),
    () => onSaved(`Участок сохранён: ${h.addressText}`));
  return (
    <tr className={h.active ? '' : 'off'}>
      <td><b>{h.addressText}</b><small>{h.active ? [h.entrances && `подъездов ${h.entrances}`, h.floors && `этажей ${h.floors}`].filter(Boolean).join(', ') : 'нет в учётной системе'}</small>{r.error && <small className="t-late">{r.error}</small>}</td>
      <td style={{ width: 260 }}><select aria-label="Участок" value={svc} onChange={(e) => setSvc(e.target.value)}><option value="">не задан — заявки диспетчеру</option>{services.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></td>
      <td style={{ width: 120 }}>{svc !== now && <button className="btn sm main" disabled={r.busy} onClick={() => void save()}>Сохранить</button>}</td>
    </tr>
  );
}

// «Дома и участки» (администратор): дом → участок (ЖЭУ). Дома приходят из учётной системы, здесь только участок.
export function HousesScreen() {
  const base = useLoad(loadBase);
  const toast = useToast();
  const [tab, setTab] = useState<'units' | 'chats'>('units');
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ q: string; items: HouseRef[] } | null>(null);
  const want = q.trim();
  useEffect(() => {
    let live = true;
    const id = setTimeout(() => { houses.find(want).then((items) => live && setFound({ q: want, items }), () => undefined); }, 300);
    return () => { live = false; clearTimeout(id); };
  }, [want]);
  const d = base.data;
  const saved = (t: string) => { toast.say(t); void base.reload(); };
  return (
    <div className="body">
      <div className="top"><label className="search"><Icon name="search" /><input placeholder="Улица и дом" aria-label="Найти дом" value={q} onChange={(e) => { setQ(e.target.value); setTab('units'); }} /></label>
        <div className="tabs" role="tablist" aria-label="Раздел">
          <button role="tab" aria-selected={tab === 'units'} className={tab === 'units' ? 'on' : ''} onClick={() => setTab('units')}>Участки</button>
          <button role="tab" aria-selected={tab === 'chats'} className={tab === 'chats' ? 'on' : ''} onClick={() => setTab('chats')}>Домовые чаты</button></div></div>
      <div className="content">
        <div className="mainc">
          {base.error != null && <div className="err" role="alert"><span>{errorText(base.error)}</span></div>}
          {tab === 'chats' ? <div className="box"><h1 className="h">Домовые чаты</h1><HouseChats onSay={toast.say} /></div> : <div className="box">
            <h1 className="h">Дома и участки{d && <span className="dim"> · с участком {d.links.length}</span>}</h1>
            <p className="hint">Заявка по дому идёт его участку, если учётная система явно не передала её Аварийной или Электрослужбе. Уже созданные заявки не меняются.</p>
            <table>
              <thead><tr><th>Дом</th><th style={{ width: 260 }}>Участок</th><th style={{ width: 120 }} /></tr></thead>
              <tbody>
                {!d || !found ? <tr><td colSpan={3}><div className="empty">Загрузка…</div></td></tr>
                  : found.items.length ? found.items.map((h) => <Row key={`${h.id}:${d.links.length}`} h={h} links={d.links} services={d.services} onSaved={saved} />)
                    : <tr><td colSpan={3}><div className="empty"><b>Дом не найден</b>Проверьте улицу и номер.</div></td></tr>}
              </tbody>
            </table>
          </div>}
        </div>
      </div>
      <Toast t={toast} onOpen={() => undefined} />
    </div>
  );
}
