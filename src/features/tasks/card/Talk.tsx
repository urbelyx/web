import { useCallback, useEffect, useState } from 'react';
import { api } from '../../../api/client';
import type { components } from '../../../api/schema.d';
import type { Task } from '../../../api/types';
import { useRun } from '../actions/useRun';
import { when } from '../format';
import { Gallery, type Fetch } from './Gallery';

type List = components['schemas']['ResidentMessageList'];
type Message = List['items'][number];

async function load(taskId: string): Promise<List> {
  const r = await api.GET('/tasks/{taskId}/resident-messages', { params: { path: { taskId } } });
  if (r.error || !r.data) throw r.error;
  return r.data;
}

function Item({ m, get, now }: { m: Message; get: Fetch; now: number }) {
  const who = m.from === 'resident' ? 'Житель' : (m.authorName ?? 'Сотрудник');
  const text = m.kind === 'call_request' ? 'Просит связаться с ним по этой заявке.' : m.text;
  return (
    <div className={`msg ${m.from}`}>
      <div className="dim small">{who} · {when(m.createdAt, now)}</div>
      {text && <p>{text}</p>}
      {m.photos.length > 0 && <Gallery pics={m.photos.map((p) => ({ id: p.id, author: who, at: m.createdAt }))} get={get} now={now} />}
    </div>
  );
}

function Read({ taskId, onDone }: { taskId: string; onDone: () => void }) {
  const r = useRun();
  const send = () => r.run(async () => {
    const res = await api.POST('/tasks/{taskId}/resident-messages/read', { params: { path: { taskId } } });
    if (res.error) throw res.error;
  }, onDone);
  return <div className="waiting"><span className="badge b-need">Житель ждёт ответа</span>
    <button className="btn sm" disabled={r.busy} onClick={() => void send()}>Прочитано</button>
    {r.error && <small className="t-late" role="alert">{r.error}</small>}</div>;
}

// Переписка с жителем по заявке из MAX: что он дописал, его фото и оценка. at — время последней загрузки списка заявок:
// вместе с ним обновляется и переписка.
export function Talk({ t, now, at, canAct, onDone }: { t: Task; now: number; at: number | null; canAct: boolean; onDone: () => void }) {
  const [data, setData] = useState<List | null>(null);
  const [failed, setFailed] = useState(false);
  const taskId = t.id;
  const chat = t.source.kind === 'messenger';
  useEffect(() => {
    if (!chat) return;
    let live = true;
    load(taskId).then((x) => { if (live) { setData(x); setFailed(false); } }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [chat, taskId, at]);
  const get: Fetch = useCallback(async (photoId, size) => {
    const r = await api.GET('/tasks/{taskId}/resident-messages/photos/{photoId}', { params: { path: { taskId, photoId }, query: { size } }, parseAs: 'blob' });
    if (r.error || !r.data) throw r.error;
    return r.data as Blob;
  }, [taskId]);
  if (!chat) return null;
  if (!data) return failed ? <div className="photos"><h3>Переписка с жителем</h3><div className="dim">Не загрузилась. Откройте заявку ещё раз.</div></div> : null;
  if (!data.items.length && !data.rating) return null;
  return (
    <div className="photos talk">
      <h3>Переписка с жителем</h3>
      {data.items.map((m) => <Item key={m.id} m={m} get={get} now={now} />)}
      {data.rating && <div className="msg resident"><b className={data.rating.score <= 3 ? 't-late' : ''}>Оценка жителя: {data.rating.score} из 5</b>{data.rating.comment && <p>{data.rating.comment}</p>}</div>}
      {t.residentWaiting && canAct && <Read taskId={taskId} onDone={onDone} />}
    </div>
  );
}
