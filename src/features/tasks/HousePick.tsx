import { useEffect, useState } from 'react';
import { houses, type HouseRef } from '../../api/admin';

// Поиск дома по справочнику: ядро ищет по словам адреса. Не нашёлся — заявка уйдёт с адресом текстом.
function useHouses(q: string) {
  const [found, setFound] = useState<{ q: string; items: HouseRef[] } | null>(null);
  const want = q.trim();
  useEffect(() => {
    if (want.length < 3) return;
    let live = true;
    const id = setTimeout(() => { houses.find(want).then((items) => live && setFound({ q: want, items }), () => undefined); }, 300);
    return () => { live = false; clearTimeout(id); };
  }, [want]);
  return want.length >= 3 && found?.q === want ? found.items : [];
}

export function House({ value, onPick }: { value: HouseRef | null; onPick: (h: HouseRef | null, text: string) => void }) {
  const [q, setQ] = useState('');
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
