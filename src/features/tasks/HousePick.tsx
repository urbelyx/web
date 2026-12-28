import { useState } from 'react';
import type { HouseRef } from '../../api/admin';
import { useHouses } from './useHouses';

// text — адрес, который уже набрали (черновик).
// Не нашёлся в справочнике — заявка уйдёт с адресом текстом.
export function House({ value, text = '', onPick }: { value: HouseRef | null; text?: string; onPick: (h: HouseRef | null, text: string) => void }) {
  const [q, setQ] = useState(text);
  const list = useHouses(value ? '' : q);
  if (value) return <div className="picked"><b>{value.addressText}</b><button className="lnk" onClick={() => { onPick(null, ''); setQ(''); }}>Другой адрес</button></div>;
  return (
    <>
      <input value={q} placeholder="Улица и дом" aria-label="Адрес" onChange={(e) => { setQ(e.target.value); onPick(null, e.target.value); }} />
      {list.length > 0 && <div className="opts">{list.slice(0, 6).map((h) => <button key={h.id} className="opt" onClick={() => onPick(h, h.addressText)}>{h.addressText}</button>)}</div>}
      {q.trim().length >= 3 && !list.length && <div className="dim">В справочнике не нашли. Заявка уйдёт с адресом как написано, дом определит программа или диспетчер.</div>}
    </>
  );
}
