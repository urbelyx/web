import { useEffect, useState } from 'react';
import { api } from '../../../api/client';
import type { components } from '../../../api/schema.d';
import type { Task } from '../../../api/types';
import { useRun } from '../actions/useRun';
import { when } from '../format';

type Note = components['schemas']['TaskNote'];
const KIND: Record<Note['kind'], string> = { progress: '', complete: 'Отчёт', return: 'Вернули' };

async function load(taskId: string): Promise<Note[]> {
  const r = await api.GET('/tasks/{taskId}/notes', { params: { path: { taskId } } });
  if (r.error || !r.data) throw r.error;
  return r.data.items;
}

function Add({ taskId, onAdded }: { taskId: string; onAdded: () => void }) {
  const [text, setText] = useState('');
  const r = useRun();
  const send = () => r.run(async (key) => {
    const res = await api.POST('/tasks/{taskId}/notes', { params: { path: { taskId }, header: { 'Idempotency-Key': key } }, body: { text: text.trim() } });
    if (res.error) throw res.error;
  }, () => { setText(''); onAdded(); });
  return (
    <div className="addnote">
      <textarea aria-label="Как идёт работа" placeholder="Как идёт работа, например: заменил вентиль, жду прокладку" maxLength={1000} rows={2} value={text} onChange={(e) => setText(e.target.value)} />
      {r.error && <small className="t-late" role="alert">{r.error}</small>}
      <button className="btn sm" disabled={!text.trim() || r.busy} onClick={() => void send()}>Записать</button>
    </div>
  );
}

// Ход работы: исполнитель или мастер пишет, что сделано и чего ждём. Статус заявки не меняется.
export function Notes({ t, now, canAdd, onAdded }: { t: Task; now: number; canAdd: boolean; onAdded?: () => void }) {
  const [items, setItems] = useState<Note[] | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    load(t.id).then((x) => { if (live) setItems(x); }, () => { if (live) setItems([]); });
    return () => { live = false; };
  }, [t.id, t.version, tick]);
  if (!items || (!items.length && !canAdd)) return null;
  return (
    <div className="hist">
      <h3>Ход работы</h3>
      {items.map((n) => (
        <div key={n.id}><span>{when(n.createdAt, now)}</span><span>{KIND[n.kind] ? `${KIND[n.kind]}: ` : ''}{n.text} <span className="who">· {n.authorName ?? 'программа'}</span></span></div>
      ))}
      {canAdd && <Add taskId={t.id} onAdded={() => { setTick((x) => x + 1); onAdded?.(); }} />}
    </div>
  );
}
