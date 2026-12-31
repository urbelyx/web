import { useState } from 'react';
import { errorText } from '../../../api/errors';
import { canPassTo, contactReady, refer, partners, standing, type Partner } from '../../../api/partners';
import type { Task } from '../../../api/types';
import { useLoad } from '../../../app/useLoad';
import type { TasksState } from '../useTasks';
import { useRun } from './useRun';

type Kind = 'contacts' | 'passed';
const nowLocal = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

async function loadBase(t: Task) {
  const [list, house] = await Promise.all([partners.list(), t.address.houseId ? standing.get(t.address.houseId, t.workTypeId) : null]);
  // Первой — организация, которая работает на доме, затем управляющая.
  const first = house?.serving.find((a) => a.performer === 'partner')?.partnerId ?? house?.partner?.id;
  // Чужой дом: обращение уходит совсем. На нашем или неясном заявка остаётся у службы (решение владельца, 25.12).
  return { away: house?.kind === 'foreign', list: [...list].sort((a, b) => Number(b.id === first) - Number(a.id === first)), pass: canPassTo(house), first };
}

function Why({ kind, p, pass }: { kind: Kind; p: Partner; pass: Set<string | null> }) {
  if (kind === 'contacts') {
    return contactReady(p) ? <div className="note" role="status">Продиктуйте жителю: {p.title}, {p.phone}{p.hours ? `, ${p.hours}` : ''}</div>
      : <div className="note">Телефон этой организации не заполнен или не проверен. Его вносит администратор в разделе «Организации».</div>;
  }
  return pass.has(p.id) ? null : <div className="note">Нет действующей договорённости о передаче по этому дому и виду работ. Можно только дать контакты.</div>;
}

// Другая организация: дать её контакты или передать ей работу. Это два разных результата, ремонтом не считается ни один.
export function Referral({ t, st, onDone, onBack }: { t: Task; st: TasksState; onDone: (text: string) => void; onBack: () => void }) {
  const base = useLoad(() => loadBase(t));
  const [kind, setKind] = useState<Kind>(t.status === 'in_progress' ? 'passed' : 'contacts');
  const [picked, setPicked] = useState('');
  const [by, setBy] = useState('');
  const [at, setAt] = useState(nowLocal);
  const [note, setNote] = useState('');
  const r = useRun(() => void st.tasks.reload());
  const back = <button className="btn" onClick={onBack}>Назад</button>;
  if (base.error != null) return <><div className="note" role="alert">{errorText(base.error)}</div><div className="row"><button className="btn" onClick={() => void base.reload()}>Повторить</button>{back}</div></>;
  if (!base.data) return <div className="dim">Загружается…</div>;
  const { list, pass, first, away } = base.data;
  if (!list.length) return <><div className="note">В справочнике нет организаций. Их добавляет администратор в разделе «Организации».</div><div className="row">{back}</div></>;
  const id = picked || first || '';
  const p = list.find((x) => x.id === id);
  const ready = !!p && (kind === 'contacts' ? contactReady(p) : pass.has(p.id) && !!by.trim() && !!at);
  const send = () => r.run((key) => refer(t, key, {
    kind, partnerId: id, ...(note.trim() ? { note: note.trim() } : {}), ...(kind === 'passed' ? { acceptedBy: by.trim(), acceptedAt: new Date(at).toISOString() } : {}),
  }), () => onDone(kind === 'contacts' ? `Предоставлены контакты: ${p!.title}` : away ? `Передано организации: ${p!.title}` : `Работу делает ${p!.title}. Заявка открыта, результат проверяем мы`));
  return (
    <>
      <b>Другая организация</b>
      <select className="sel" aria-label="Организация" value={id} onChange={(e) => setPicked(e.target.value)}>
        {!id && <option value="">Выберите организацию</option>}
        {list.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
      </select>
      <div className="opts" role="radiogroup">
        {t.status !== 'in_progress' && <label><input type="radio" name="hkind" checked={kind === 'contacts'} onChange={() => setKind('contacts')} /> Дать жителю контакты</label>}
        <label><input type="radio" name="hkind" checked={kind === 'passed'} onChange={() => setKind('passed')} /> {away ? 'Передать обращение' : 'Отдать работу'}</label>
      </div>
      {p && <Why kind={kind} p={p} pass={pass} />}
      {kind === 'passed' && p && pass.has(p.id) && <div className="form">
        <label>Кто принял<input maxLength={200} value={by} onChange={(e) => setBy(e.target.value)} /></label>
        <label>Когда приняли<input type="datetime-local" value={at} max={nowLocal()} onChange={(e) => setAt(e.target.value)} /></label>
      </div>}
      {kind === 'passed' && !away && p && pass.has(p.id) && <div className="dim">Заявка останется открытой у службы. Когда организация закончит, результат проверит наш сотрудник.</div>}
      <textarea rows={2} maxLength={2000} placeholder="Заметка, если нужна" aria-label="Заметка" value={note} onChange={(e) => setNote(e.target.value)} />
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <div className="row">
        <button className="btn main" disabled={!ready || r.busy} onClick={() => void send()}>{kind === 'contacts' ? 'Контакты даны, закрыть' : away ? 'Передано, закрыть' : 'Отдать работу'}</button>
        {back}
      </div>
    </>
  );
}
