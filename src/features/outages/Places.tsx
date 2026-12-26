import { useState } from 'react';
import type { PlaceInput } from '../../api/outages';
import { useHouses } from '../tasks/useHouses';
import { words } from './text';

export interface Picked { houseId: string; address: string; entrances: string; risers: string }
export const picked = (houseId: string, address: string): Picked => ({ houseId, address, entrances: '', risers: '' });

/** Пустые подъезды и стояки — отключён весь дом. */
export const placesOf = (list: Picked[]): PlaceInput[] => list.map((p) => {
  const [entrances, risers] = [words(p.entrances), words(p.risers)];
  return { houseId: p.houseId, ...(entrances.length && { entrances }), ...(risers.length && { risers }) };
});

// Дома отключения: можно добавить несколько, у каждого — свои подъезды и стояки.
export function Places({ list, onChange }: { list: Picked[]; onChange: (l: Picked[]) => void }) {
  const [q, setQ] = useState('');
  const found = useHouses(q).filter((h) => !list.some((p) => p.houseId === h.id));
  const set = (id: string, over: Partial<Picked>) => onChange(list.map((p) => (p.houseId === id ? { ...p, ...over } : p)));
  return (
    <div className="places">
      <label>Дома<input value={q} placeholder="Улица и номер дома" onChange={(e) => setQ(e.target.value)} /></label>
      {found.length > 0 && <div className="opts">{found.slice(0, 6).map((h) => <button key={h.id} className="opt" onClick={() => { onChange([...list, picked(h.id, h.addressText)]); setQ(''); }}>{h.addressText}</button>)}</div>}
      {q.trim().length >= 3 && !found.length && <div className="dim small">По этим словам домов в справочнике нет.</div>}
      {list.map((p) => (
        <div className="place" key={p.houseId} role="group" aria-label={p.address}>
          <div className="mrow"><span><b>{p.address}</b></span><button className="lnk" onClick={() => onChange(list.filter((x) => x.houseId !== p.houseId))}>Убрать</button></div>
          <div className="two">
            <label>Подъезды<input value={p.entrances} placeholder="все" onChange={(e) => set(p.houseId, { entrances: e.target.value })} /></label>
            <label>Стояки<input value={p.risers} placeholder="все" onChange={(e) => set(p.houseId, { risers: e.target.value })} /></label>
          </div>
        </div>
      ))}
      {list.length > 0 && <div className="dim small">Несколько подъездов или стояков — через запятую. Пусто — весь дом.</div>}
    </div>
  );
}
