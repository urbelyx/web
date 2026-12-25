import { useMemo, useState } from 'react';
import { createTask, type HouseRef } from '../../api/admin';
import { unparsed, type UnparsedMessage } from '../../api/unparsed';
import { House } from './HousePick';
import type { Can } from '../../app/rights';
import { targetForNew } from './actions/ownService';
import { errorText } from '../../api/errors';
import { useRun } from './actions/useRun';
import type { TasksState } from './useTasks';

const Title = ({ from }: { from: UnparsedMessage | null }) => <>
  <h2>{from ? 'Заявка по сообщению жителя' : 'Новая заявка'}</h2>
  {from && from.photos > 0 && <p className="dim">Снимков в сообщении: {from.photos}. Они попадут в переписку заявки.</p>}
</>;

/** Связать новую заявку с сообщением жителя, по которому её завели. Ответ — что сказать диспетчеру. */
async function linkMessage(messageId: string, t: { id: string; number: number }): Promise<string> {
  const linked = await unparsed.close(messageId, t.id).catch((e: unknown) => {
    throw Object.assign(new Error(`Заявка №${t.number} создана, но сообщение жителя к ней не приложено: ${errorText(e)} Нажмите ещё раз, вторая заявка не появится.`), { code: 'not_linked' });
  });
  return linked ? `Заявка №${t.number} создана, жителю отправлен номер` : `Заявка №${t.number} создана. Сообщение к этому времени уже закрыли: проверьте, нет ли второй заявки`;
}

// «Новая заявка» (право tasks.create): по телефонному звонку или обращению лично. Службу выбирает ядро по своим правилам.
// from — по сообщению жителя, которое программа не разобрала.
export function NewTask({ st, can, from = null, onDone, onClose }: { st: TasksState; can: Can; from?: UnparsedMessage | null; onDone: (text: string, id: string) => void; onClose: () => void }) {
  const [house, setHouse] = useState<HouseRef | null>(null);
  const [addr, setAddr] = useState('');
  const [premise, setPremise] = useState('');
  const [phone, setPhone] = useState(from?.phone ?? '');
  const [text, setText] = useState(from?.text?.slice(0, 2000) ?? '');
  const [made, setMade] = useState<{ id: string; number: number } | null>(null);
  const [q, setQ] = useState('');
  const [wt, setWt] = useState('');
  const [svc, setSvc] = useState('');
  const r = useRun();
  const types = useMemo(() => (st.dir.data?.workTypes ?? []).filter((w) => !w.notification && w.title.toLowerCase().includes(q.toLowerCase().trim())), [st.dir.data, q]);
  const chosen = st.dir.data?.workTypes.find((w) => w.id === wt);
  const title = chosen?.title ?? '';
  const services = st.dir.data?.services ?? [];
  const to = targetForNew(can, services, st.dir.data?.houseService.find((h) => h.houseId === house?.id)?.serviceId, chosen);
  const serviceId = to.serviceId ?? (to.choose ? svc : '');
  const ok = addr.trim() && wt && text.trim() && !to.stop && (!to.choose || svc);
  const go = () => r.run(async (key) => {
    const t = made ?? await createTask({ title, workTypeId: wt, description: text.trim(), ...(serviceId ? { serviceId } : {}), ...(phone.trim() ? { applicantPhone: phone.trim() } : {}),
      address: { text: addr.trim(), houseId: house?.id ?? null, premise: premise.trim() || null } }, key);
    if (from) setMade(t);
    onDone(from ? await linkMessage(from.id, t) : `Заявка №${t.number} создана`, t.id);
  }, () => undefined);
  return (
    <aside className="card open" aria-label="Новая заявка">
      <button className="x" onClick={onClose} title="Закрыть">×</button>
      <div className="in form">
        <Title from={from} />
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
        {to.choose && <label>Служба<select value={svc} onChange={(e) => setSvc(e.target.value)}><option value="">— выберите —</option>
          {services.filter((s) => can.in('tasks.create', s.id)).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>}
        {to.stop && <div className="note" role="status">{to.stop}</div>}
        {r.error && <div className="note" role="alert">{r.error}</div>}
      </div>
      <div className="foot"><button className="btn main" disabled={!ok || r.busy} onClick={() => void go()}>{ok || to.stop ? 'Создать заявку' : `Заполните адрес, что случилось${to.choose ? ', вид работ и службу' : ' и вид работ'}`}</button></div>
    </aside>
  );
}
