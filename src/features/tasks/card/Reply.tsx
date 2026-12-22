import { useState } from 'react';
import { api } from '../../../api/client';
import type { Task } from '../../../api/types';
import { useRun } from '../actions/useRun';

// Ответ жителю в чат MAX, откуда пришла заявка. Отправляет бот. Показывается, только если ответы включены в «Возможностях».
export function Reply({ t, onDone }: { t: Task; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [said, setSaid] = useState(false);
  const [text, setText] = useState('');
  const [sure, setSure] = useState(false);
  const r = useRun();
  // Заявка из домового чата: заявителя нет, отвечать некому.
  if (t.source.kind !== 'messenger' || t.aiCreated) return null;
  if (!open) return <div className="sec">{said && <p className="okmsg" role="status">Ответ ушёл жителю в MAX.</p>}<button className="btn sm" onClick={() => { setOpen(true); setSaid(false); }}>Ответить жителю…</button></div>;
  const send = () => r.run(async (key) => {
    const res = await api.POST('/tasks/{taskId}/resident-reply', { params: { path: { taskId: t.id }, header: { 'Idempotency-Key': key } }, body: { text: text.trim() } });
    if (res.error) throw res.error;
  }, () => { setText(''); setSure(false); setOpen(false); setSaid(true); onDone(); });
  return (
    <div className="addnote">
      <h3>Ответ жителю</h3>
      <textarea aria-label="Текст ответа жителю" rows={3} maxLength={1000} placeholder="Например: заявку приняли, мастер придёт завтра до 12:00" value={text} onChange={(e) => { setText(e.target.value); setSure(false); }} />
      {r.error && <small className="t-late" role="alert">{r.error}</small>}
      {!sure ? <span className="row2">
        <button className="btn sm" disabled={!text.trim()} onClick={() => setSure(true)}>Отправить…</button>
        <button className="btn sm" onClick={() => setOpen(false)}>Отмена</button>
      </span> : <span className="row2"><span>Житель увидит это сообщение в MAX. Отправить?</span>
        <button className="btn sm main" disabled={r.busy} onClick={() => void send()}>Да, отправить</button>
        <button className="btn sm" onClick={() => setSure(false)}>Нет</button></span>}
    </div>
  );
}
