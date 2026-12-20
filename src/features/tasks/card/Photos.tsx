import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../../../api/client';
import type { Task } from '../../../api/types';
import { when } from '../format';

type Shot = { id: string; url: string; author: string; at: string };

// Снимок ядро отдаёт только с ключом входа и без кэша, поэтому <img src="/api/..."> не подойдёт:
// забираем файлом и показываем по временной ссылке, которую убираем при закрытии карточки.
async function loadShots(taskId: string): Promise<Shot[]> {
  const list = await api.GET('/tasks/{taskId}/photos', { params: { path: { taskId } } });
  if (list.error || !list.data) throw list.error;
  return Promise.all(list.data.items.map(async (p) => {
    return { id: p.id, url: await blobUrl(taskId, p.id, 'small'), author: p.authorName ?? '', at: p.createdAt };
  }));
}

// small — уменьшенная копия (до 480 точек) для значков; полный снимок — только когда фото открыли.
async function blobUrl(taskId: string, photoId: string, size: 'small' | 'full'): Promise<string> {
  const r = await api.GET('/tasks/{taskId}/photos/{photoId}', { params: { path: { taskId, photoId }, query: { size } }, parseAs: 'blob' });
  if (r.error || !r.data) throw r.error;
  return URL.createObjectURL(r.data as Blob);
}

function useFull(taskId: string, s: Shot): string {
  const [url, setUrl] = useState(s.url);
  useEffect(() => {
    let live = true;
    let made = '';
    blobUrl(taskId, s.id, 'full').then((u) => { made = u; if (live) setUrl(u); else URL.revokeObjectURL(u); }, () => undefined);
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [taskId, s.id]);
  return url;
}

function Big({ taskId, s, now, onClose }: { taskId: string; s: Shot; now: number; onClose: () => void }) {
  const url = useFull(taskId, s);
  useEffect(() => {
    // Раньше общих клавиш списка: Esc закрывает только фото, карточка остаётся.
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    document.addEventListener('keydown', key, true);
    return () => document.removeEventListener('keydown', key, true);
  }, [onClose]);
  // В body, а не внутри карточки: карточка на узком экране сдвинута, и fixed считался бы от неё.
  return createPortal(
    <div className="photo-big" role="dialog" aria-label="Фото к заявке" onClick={onClose}>
      <img src={url} alt={`Фото к заявке${s.author ? `, ${s.author}` : ''}`} />
      <p>{[s.author, when(s.at, now)].filter(Boolean).join(' · ')} <button className="lnk" onClick={onClose}>Закрыть</button></p>
    </div>,
    document.body,
  );
}

// Фото, которые приложил работник. Только просмотр: снимают и убирают фото в приложении.
export function Photos({ t, now }: { t: Task; now: number }) {
  const [shots, setShots] = useState<Shot[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [big, setBig] = useState<Shot | null>(null);
  const count = t.photoCount ?? 0;
  useEffect(() => {
    if (!count) return;
    let live = true;
    let made: Shot[] = [];
    loadShots(t.id).then((x) => { made = x; if (live) setShots(x); else x.forEach((s) => URL.revokeObjectURL(s.url)); }, () => { if (live) setFailed(true); });
    return () => { live = false; made.forEach((s) => URL.revokeObjectURL(s.url)); };
  }, [t.id, count]);
  if (!count) return null;
  return (
    <div className="photos">
      <h3>Фото<span className="dim"> · {count}</span></h3>
      {failed ? <div className="dim">Фото не загрузились. Откройте заявку ещё раз.</div>
        : !shots ? <div className="dim">Загружаются…</div>
          : <div className="grid">{shots.map((s, i) => (
            <button key={s.id} className="th" onClick={() => setBig(s)} aria-label={`Открыть фото ${i + 1}`}><img src={s.url} alt="" /></button>
          ))}</div>}
      {big && <Big taskId={t.id} s={big} now={now} onClose={() => setBig(null)} />}
    </div>
  );
}
