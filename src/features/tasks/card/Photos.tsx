import { useCallback, useEffect, useState } from 'react';
import { api } from '../../../api/client';
import type { Task } from '../../../api/types';
import { Gallery, type Fetch, type Pic } from './Gallery';

async function loadPics(taskId: string): Promise<Pic[]> {
  const list = await api.GET('/tasks/{taskId}/photos', { params: { path: { taskId } } });
  if (list.error || !list.data) throw list.error;
  return list.data.items.map((p) => ({ id: p.id, author: p.authorName ?? '', at: p.createdAt }));
}

// Фото, которые приложил работник. Только просмотр: снимают и убирают фото в приложении.
export function Photos({ t, now }: { t: Task; now: number }) {
  const [pics, setPics] = useState<Pic[] | null>(null);
  const [failed, setFailed] = useState(false);
  const count = t.photoCount ?? 0;
  const taskId = t.id;
  // small — уменьшенная копия (до 480 точек) для значков; полный снимок — только когда фото открыли.
  const get: Fetch = useCallback(async (photoId, size) => {
    const r = await api.GET('/tasks/{taskId}/photos/{photoId}', { params: { path: { taskId, photoId }, query: { size } }, parseAs: 'blob' });
    if (r.error || !r.data) throw r.error;
    return r.data as Blob;
  }, [taskId]);
  useEffect(() => {
    if (!count) return;
    let live = true;
    loadPics(taskId).then((x) => { if (live) setPics(x); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [taskId, count]);
  if (!count) return null;
  return (
    <div className="photos">
      <h3>Фото<span className="dim"> · {count}</span></h3>
      {failed ? <div className="dim">Фото не загрузились. Откройте заявку ещё раз.</div>
        : !pics ? <div className="dim">Загружаются…</div> : <Gallery pics={pics} get={get} now={now} />}
    </div>
  );
}
