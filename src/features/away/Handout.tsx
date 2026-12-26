import { errorText } from '../../api/errors';
import type { Task } from '../../api/types';
import type { Can } from '../../app/rights';
import { duration, flat, plural } from '../tasks/format';
import { clarification, isEmergency, minutesLeft } from '../tasks/model';
import { waitingToo, waitLine } from '../tasks/wait';
import type { Away } from './away';
import { useHandout, type Taker } from './useHandout';

const label = (w: Taker) => [w.name, w.skills || 'специальность не указана', w.onDuty && 'на смене', `${w.open} ${plural(w.open, 'заявка', 'заявки', 'заявок')}${waitingToo(w.waiting)}`].filter(Boolean).join(' · ');

function Item({ t, now, takers, who, busy, onPick }: { t: Task; now: number; takers: Taker[] | null; who: string; busy: boolean; onPick: (who: string) => void }) {
  const left = minutesLeft(t, now);
  const work = t.workTypeTitle ?? '';
  const what = [work, work ? clarification(t, work) : t.title].filter(Boolean).join(': ');
  const place = [t.address.text, flat(t.address.premise)].filter(Boolean).join(', ');
  return (
    <li>
      <div><b>№{t.number}</b> {what}{isEmergency(t) && <span className="badge b-emg">Авария</span>}{t.status === 'in_progress' && <span className="badge b-work">Уже начата</span>}{t.wait && <span className="badge b-asg">{waitLine(t)}</span>}</div>
      <div className="dim">{place || 'Адрес не указан'} · {left < 0 ? <span className="t-late">просрочена на {duration(left)}</span> : `осталось ${duration(left)}`}</div>
      {takers === null ? <p className="t-late">Список сотрудников не загрузился.</p>
        : !takers.length ? <p className="need">В службе «{t.serviceName}» сейчас некому отдать. Передайте заявку в другую службу из её карточки.</p>
        : <select className="sel" aria-label={`Кому отдать №${t.number}`} disabled={busy} value={takers.some((w) => w.id === who) ? who : ''} onChange={(e) => onPick(e.target.value)}>
          <option value="">Кому отдать…</option>{takers.map((w) => <option key={w.id} value={w.id}>{label(w)}</option>)}</select>}
    </li>
  );
}

/** Раздать заявки отсутствующего. Каждой — свой исполнитель или все одному; заранее никого не отмечаем. */
export function Handout({ who, can, onClose, onDone }: { who: Away; can: Can; onClose: () => void; onDone: (text: string, left: number) => void }) {
  const h = useHandout(who.id, (t) => can.task('tasks.assign', t), onDone);
  const busy = h.step !== null;
  const everyone = [...new Map(h.tasks.flatMap((t) => h.takersOf(t) ?? []).map((w) => [w.id, w])).values()];
  const n = h.ready.length;
  return <>
    <div className="shade open" onClick={busy ? undefined : onClose} />
    <aside className="card open handout" aria-label="Заявки отсутствующего">
      <div className="in">
        <div className="no">{who.why} <button className="lnk" disabled={busy} onClick={onClose}>Закрыть</button></div>
        <h2>{who.name}: раздать заявки</h2>
        {h.data.error != null && <div className="note" role="alert">{errorText(h.data.error)} <button className="lnk" onClick={() => void h.data.reload()}>Повторить</button></div>}
        {!h.data.data && !h.data.error && <div className="dim">Загружается…</div>}
        {h.data.data && !h.tasks.length && <p>Открытых заявок за сотрудником нет.</p>}
        {h.tasks.some((t) => t.status === 'in_progress') && <div className="note" role="status">Начатая заявка у прежнего исполнителя пропадёт. Если отчёт написан без связи, он придёт на разбор ответственному.</div>}
        {h.tasks.length > 1 && everyone.length > 0 && <label className="all">Всё одному<select className="sel" aria-label="Всё одному" disabled={busy} value="" onChange={(e) => h.pickAll(e.target.value)}>
          <option value="">Выбрать для всех…</option>{everyone.map((w) => <option key={w.id} value={w.id}>{label(w)}</option>)}</select></label>}
        <ul>{h.tasks.map((t) => <Item key={t.id} t={t} now={h.data.at ?? 0} takers={h.takersOf(t)} who={h.picks[t.id] ?? ''} busy={busy} onPick={(p) => h.pick(t.id, p)} />)}</ul>
      </div>
      {(h.tasks.length > 0 || h.bad.length > 0) && <div className="foot">
        {h.bad.length > 0 && <div className="note" role="alert">Не вышло:<ul>{h.bad.map((b) => <li key={b}>{b}</li>)}</ul></div>}
        {h.tasks.length > 0 && <button className="btn main" disabled={!n || busy} onClick={() => void h.give()}>
          {busy ? `Передаётся ${h.step! + 1}…` : n ? `Отдать ${n} ${plural(n, 'заявку', 'заявки', 'заявок')}` : 'Выберите, кому'}</button>}
      </div>}
    </aside>
  </>;
}
