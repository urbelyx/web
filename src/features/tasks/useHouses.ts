import { useEffect, useState } from 'react';
import { houses, type HouseRef } from '../../api/admin';

// Поиск дома по справочнику: ядро ищет по словам адреса.
export function useHouses(q: string) {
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
