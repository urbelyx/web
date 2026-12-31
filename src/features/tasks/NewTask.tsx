import { useEffect, useMemo, useRef } from 'react';
import type { NewTask as Body } from '../../api/admin';
import type { Task } from '../../api/types';
import type { UnparsedMessage } from '../../api/unparsed';
import { House } from './HousePick';
import { HouseNow } from '../housenow/HouseNow';
import type { Can } from '../../app/rights';
import { NOTE_HINT } from './card/OfferNote';
import { targetForNew } from './actions/ownService';
import { draftId, dropDraft, fieldsOf, sendDraft, setFields, useDraft, type Fields } from './drafts';
import type { TasksState } from './useTasks';

const Title = ({ from }: { from: UnparsedMessage | null }) => <>
  <h2>{from ? 'Заявка по сообщению жителя' : 'Новая заявка'}</h2>
  {from && from.photos > 0 && <p className="dim">Снимков в сообщении: {from.photos}. Они попадут в переписку заявки.</p>}
</>;

const MONTH_MS = 31 * 24 * 3_600_000;
/** Срок идёт со времени, когда житель написал. Часы телефона бывают неверны: такое время не отправляем. */
function writtenAt(from: UnparsedMessage | null): { receivedAt?: string } {
  const ago = from?.sentAt ? Date.now() - Date.parse(from.sentAt) : -1;
  return from?.sentAt && ago > 0 && ago < MONTH_MS ? { receivedAt: from.sentAt } : {};
}

/** Готова ли форма и что уйдёт в ядро. */
function prepare(f: Fields, st: TasksState, can: Can) {
  const chosen = st.dir.data?.workTypes.find((w) => w.id === f.wt);
  const to = targetForNew(can, st.dir.data?.services ?? [], st.dir.data?.houseService.find((h) => h.houseId === f.house?.id)?.serviceId, chosen);
  const serviceId = to.serviceId ?? (to.choose ? f.svc : '');
  const body: Body = { title: chosen?.title ?? '', workTypeId: f.wt, description: f.text.trim(), ...(f.note.trim() ? { offerNote: f.note.trim() } : {}), ...(serviceId ? { serviceId } : {}), ...(f.phone.trim() ? { applicantPhone: f.phone.trim() } : {}),
    address: { text: f.addr.trim(), houseId: f.house?.id ?? null, premise: f.premise.trim() || null } };
  return { to, body, ok: !!f.addr.trim() && !!chosen && !!f.text.trim() && !to.stop && (!to.choose || !!f.svc) };
}

function WorkTypes({ f, set, st }: { f: Fields; set: (c: Partial<Fields>) => void; st: TasksState }) {
  const types = useMemo(() => (st.dir.data?.workTypes ?? []).filter((w) => !w.notification && w.title.toLowerCase().includes(f.q.toLowerCase().trim())), [st.dir.data, f.q]);
  return (
    <div className="pickwt">
      <h4>Что сделать</h4>
      <input placeholder="Найти вид работ" value={f.q} onChange={(e) => set({ q: e.target.value })} aria-label="Найти вид работ" />
      <div className="chips">{types.slice(0, f.q ? 12 : 8).map((w) => <button key={w.id} className={f.wt === w.id ? 'on' : ''} onClick={() => set({ wt: w.id })}>{w.title}</button>)}</div>
    </div>
  );
}

interface Props {
  st: TasksState; can: Can; from?: UnparsedMessage | null; onClose: () => void;
  /** here — форма ещё на экране: человек не ушёл к другой заявке, пока ждали ответа. */
  onDone: (text: string, task: Task, here: boolean) => void;
  onOpen: (id: string) => void;
}

// «Новая заявка» (право tasks.create): по телефонному звонку или обращению лично. Службу выбирает ядро по своим правилам.
// from — по сообщению жителя, которое программа не разобрала. Набранное живёт в drafts.ts, а не здесь.
export function NewTask({ st, can, from = null, onDone, onClose, onOpen }: Props) {
  const d = useDraft(draftId(from));
  const f = fieldsOf(d, from);
  const set = (c: Partial<Fields>) => setFields(from, c);
  const { to, body, ok } = prepare(f, st, can);
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const go = () => void sendDraft(from, { ...body, ...writtenAt(from) }).then((r) => { if (r) onDone(r.text, r.task, here.current); });
  const busy = !!d?.busy;
  return (
    <aside className="card open" aria-label="Новая заявка">
      <button className="x" onClick={onClose} title="Закрыть">×</button>
      <div className="in form">
        <Title from={from} />
        <fieldset disabled={busy || !!d?.sent || !!d?.made}>
          <label>Адрес</label>
          <House value={f.house} text={f.addr} onPick={(house, addr) => set({ house, addr })} />
          <div className="two">
            <label>Квартира<input value={f.premise} maxLength={50} onChange={(e) => set({ premise: e.target.value })} /></label>
            <label>Телефон жителя<input value={f.phone} maxLength={32} inputMode="tel" onChange={(e) => set({ phone: e.target.value })} /></label>
          </div>
          {f.house && can('tasks.view') && <HouseNow key={f.house.id} houseId={f.house.id} premise={f.premise} owner onOpen={onOpen} />}
          <label>Что случилось<textarea rows={3} maxLength={2000} value={f.text} onChange={(e) => set({ text: e.target.value })} /></label>
          <label>Кратко для работника (можно не заполнять)<input value={f.note} maxLength={200} onChange={(e) => set({ note: e.target.value })} /></label>
          {f.note && <p className="dim small">{NOTE_HINT}</p>}
          <WorkTypes f={f} set={set} st={st} />
          {to.choose && <label>Служба<select value={f.svc} onChange={(e) => set({ svc: e.target.value })}><option value="">— выберите —</option>
            {(st.dir.data?.services ?? []).filter((s) => can.in('tasks.create', s.id)).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>}
        </fieldset>
        {to.stop && <div className="note" role="status">{to.stop}</div>}
        {d?.error && <div className="note" role="alert">{d.error}</div>}
      </div>
      <div className="foot">
        <button className="btn main" disabled={!ok || busy} onClick={go}>{d?.sent ? 'Повторить' : ok || to.stop ? 'Создать заявку' : `Заполните адрес, что случилось${to.choose ? ', вид работ и службу' : ' и вид работ'}`}</button>
        {d && !busy && <button className="lnk drop" onClick={() => { dropDraft(draftId(from)); onClose(); }}>Убрать черновик</button>}
      </div>
    </aside>
  );
}
