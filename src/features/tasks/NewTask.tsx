import { useEffect, useMemo, useState } from 'react';
import { createTask, houses, type HouseRef } from '../../api/admin';
import { useRun } from './actions/useRun';
import type { TasksState } from './useTasks';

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

function House({ value, onPick }: { value: HouseRef | null; onPick: (h: HouseRef | null, text: string) => void }) {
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
