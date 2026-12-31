import { useState } from 'react';
import { offers } from '../../../api/offers';
import type { Task } from '../../../api/types';
import { useRun } from '../actions/useRun';

export const NOTE_HINT = 'Это увидят и те, кто заявку ещё не принял. Не пишите имя, телефон и квартиру.';

/** Что сделать — словами диспетчера, до того как работник примет заявку. Принявший видит её целиком. */
export function OfferNote({ t, onDone }: { t: Task; onDone: () => void }) {
  const [text, setText] = useState<string | null>(null);
  const r = useRun(onDone);
  if (t.status !== 'new' || t.emergency) return null;
  const save = (note: string | null) => void r.run((key) => offers.setNote(t.id, note, key), () => { setText(null); onDone(); });
  if (text === null) {
    return <p className="small">{t.offerNote ? <>Работнику до принятия: {t.offerNote} </> : <span className="dim">До принятия работник видит вид работ и дом. </span>}
      <button className="lnk" onClick={() => setText(t.offerNote ?? '')}>{t.offerNote ? 'Изменить' : 'Написать, что сделать'}</button></p>;
  }
  return (
    <div className="form" role="group" aria-label="Работнику до принятия">
      <label>Кратко для работника<input value={text} maxLength={200} placeholder="Капает кран на кухне, нужна прокладка" onChange={(e) => setText(e.target.value)} /></label>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <p className="dim small">{NOTE_HINT}</p>
      <div className="row">
        <button className="btn main sm" disabled={r.busy || text.trim() === (t.offerNote ?? '')} onClick={() => save(text.trim() || null)}>Сохранить</button>
        <button className="btn sm" onClick={() => { setText(null); r.clear(); }}>Назад</button>
      </div>
    </div>
  );
}
