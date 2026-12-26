import { useState } from 'react';
import { errorText } from '../../../api/errors';
import { reports, type TaskReport } from '../../../api/reports';
import { useLoad } from '../../../app/useLoad';
import { plural } from '../format';
import { waitingToo } from '../wait';

/** Повторная проверка: кто из сотрудников службы посмотрит работу отключённого. */
export function Recheck({ r, busy, onSend, onBack }: { r: TaskReport; busy: boolean; onSend: (assigneeId: string, note: string) => void; onBack: () => void }) {
  const data = useLoad(() => reports.whoCanRecheck(r.taskId));
  const [pick, setPick] = useState('');
  const [note, setNote] = useState('');
  if (data.error) return <div className="note" role="alert">{errorText(data.error)} <button className="lnk" onClick={() => void data.reload()}>Повторить</button></div>;
  if (!data.data) return <div className="dim">Загружается список сотрудников…</div>;
  const people = data.data.filter((p) => p.personId !== r.authorId);
  if (!people.length) return <div className="note">В службе некому назначить проверку. <button className="lnk" onClick={onBack}>Назад</button></div>;
  return <>
    <b>Кто проверит работу</b>
    <div className="opts" role="radiogroup" aria-label="Кто проверит работу">
      {people.map((p) => <label key={p.personId}><input type="radio" name="recheck" checked={pick === p.personId} onChange={() => setPick(p.personId)} /> {p.name}
        {p.onDuty && <span className="duty">на смене</span>}{p.offline ? <span className="away">не на связи</span> : p.absent && <span className="away">отсутствует</span>}
        <small>{p.open} {plural(p.open, 'заявка', 'заявки', 'заявок')}{waitingToo(p.waiting)}</small></label>)}
    </div>
    <textarea rows={2} maxLength={500} placeholder="Что проверить, необязательно" aria-label="Что проверить" value={note} onChange={(e) => setNote(e.target.value)} />
    <p className="dim">Заявка останется открытой и перейдёт этому сотруднику. Отчёт и фото сохранятся.</p>
    <div className="row">
      <button className="btn main" disabled={!pick || busy} onClick={() => onSend(pick, note.trim())}>Назначить проверку</button>
      <button className="btn" onClick={onBack}>Назад</button>
    </div>
  </>;
}
