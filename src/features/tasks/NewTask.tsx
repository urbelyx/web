import { useMemo, useState } from 'react';
import { createTask, type HouseRef } from '../../api/admin';
import { House } from './HousePick';
import { useRun } from './actions/useRun';
import type { TasksState } from './useTasks';

// «Новая заявка» (право tasks.create): по телефонному звонку или обращению лично. Службу выбирает ядро по своим правилам.
export function NewTask({ st, onDone, onClose }: { st: TasksState; onDone: (text: string, id: string) => void; onClose: () => void }) {
  const [house, setHouse] = useState<HouseRef | null>(null);
  const [addr, setAddr] = useState('');
  const [premise, setPremise] = useState('');
  const [phone, setPhone] = useState('');
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [wt, setWt] = useState('');
  const r = useRun();
  const types = useMemo(() => (st.dir.data?.workTypes ?? []).filter((w) => !w.notification && w.title.toLowerCase().includes(q.toLowerCase().trim())), [st.dir.data, q]);
  const title = st.dir.data?.workTypes.find((w) => w.id === wt)?.title ?? '';
  const ok = addr.trim() && wt && text.trim();
  const go = () => r.run(async (key) => {
    const t = await createTask({ title, workTypeId: wt, description: text.trim(), ...(phone.trim() ? { applicantPhone: phone.trim() } : {}),
      address: { text: addr.trim(), houseId: house?.id ?? null, premise: premise.trim() || null } }, key);
    onDone(`Заявка №${t.number} создана`, t.id);
  }, () => undefined);
  return (
    <aside className="card open" aria-label="Новая заявка">
      <button className="x" onClick={onClose} title="Закрыть">×</button>
      <div className="in form">
        <h2>Новая заявка</h2>
        <label>Адрес</label>
        <House value={house} onPick={(h, t) => { setHouse(h); setAddr(t); }} />
        <div className="two">
          <label>Квартира<input value={premise} maxLength={50} onChange={(e) => setPremise(e.target.value)} /></label>
          <label>Телефон жителя<input value={phone} maxLength={32} inputMode="tel" onChange={(e) => setPhone(e.target.value)} /></label>
        </div>
        <label>Что случилось<textarea rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <div className="pickwt">
          <h4>Что сделать</h4>
          <input placeholder="Найти вид работ" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Найти вид работ" />
          <div className="chips">{types.slice(0, q ? 12 : 8).map((w) => <button key={w.id} className={wt === w.id ? 'on' : ''} onClick={() => setWt(w.id)}>{w.title}</button>)}</div>
        </div>
        {r.error && <div className="note" role="alert">{r.error}</div>}
      </div>
      <div className="foot"><button className="btn main" disabled={!ok || r.busy} onClick={() => void go()}>{ok ? 'Создать заявку' : 'Заполните адрес, что случилось и вид работ'}</button></div>
    </aside>
  );
}
