import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { when } from '../format';

export interface Pic { id: string; author: string; at: string }
type Size = 'small' | 'full';
/** Снимок ядро отдаёт только с ключом входа и без кэша, поэтому <img src="/api/..."> не подойдёт: берём файлом. */
export type Fetch = (id: string, size: Size) => Promise<Blob>;

// Временная ссылка на снимок. Убирается, когда снимок больше не показываем.
function useBlobUrl(get: Fetch, id: string, size: Size) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    let made = '';
    get(id, size).then((b) => { if (!live) return; made = URL.createObjectURL(b); setUrl(made); }, () => { if (live) setFailed(true); });
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [get, id, size]);
  return { url, failed };
}

function Big({ pic, get, now, onClose }: { pic: Pic; get: Fetch; now: number; onClose: () => void }) {
  const { url, failed } = useBlobUrl(get, pic.id, 'full');
  useEffect(() => {
    // Раньше общих клавиш списка: Esc закрывает только фото, карточка остаётся.
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  }, [onClose]);
  // В body, а не внутри карточки: карточка на узком экране сдвинута, и fixed считался бы от неё.
  return createPortal(
    <div className="photo-big" role="dialog" aria-label="Фото к заявке" onClick={onClose}>
      {url ? <img src={url} alt={`Фото к заявке${pic.author ? `, ${pic.author}` : ''}`} /> : <p>{failed ? 'Фото не загрузилось.' : 'Загружается…'}</p>}
      <p>{[pic.author, when(pic.at, now)].filter(Boolean).join(' · ')} <button className="lnk" onClick={onClose}>Закрыть</button></p>
    </div>,
    document.body,
  );
}

function Thumb({ pic, get, n, onOpen }: { pic: Pic; get: Fetch; n: number; onOpen: () => void }) {
  const { url, failed } = useBlobUrl(get, pic.id, 'small');
  return <button className="th" onClick={onOpen} aria-label={`Открыть фото ${n}`}>{url ? <img src={url} alt="" /> : <span className="dim">{failed ? 'Не загрузилось' : '…'}</span>}</button>;
}

/** Миниатюры; по нажатию — во весь экран. `get` должна быть одной и той же между отрисовками. */
export function Gallery({ pics, get, now }: { pics: Pic[]; get: Fetch; now: number }) {
  const [big, setBig] = useState<Pic | null>(null);
  return <>
    <div className="grid">{pics.map((p, i) => <Thumb key={p.id} pic={p} get={get} n={i + 1} onOpen={() => setBig(p)} />)}</div>
    {big && <Big pic={big} get={get} now={now} onClose={() => setBig(null)} />}
  </>;
}
