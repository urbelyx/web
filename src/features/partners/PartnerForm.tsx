import { useState } from 'react';
import { partners, type Partner, type PartnerKind } from '../../api/partners';
import { KINDS } from './kinds';
import { useRun } from '../tasks/actions/useRun';

const list = (s: string) => [...new Set(s.split(',').map((x) => x.trim()).filter(Boolean))];

export function PartnerForm({ p, onSaved, onBack }: { p?: Partner; onSaved: (t: string) => void; onBack: () => void }) {
  const [title, setTitle] = useState(p?.title ?? '');
  const [kinds, setKinds] = useState<PartnerKind[]>(p?.kinds ?? []);
  const [phone, setPhone] = useState(p?.phone ?? '');
  const [hours, setHours] = useState(p?.hours ?? '');
  const [sections, setSections] = useState(p?.sections.join(', ') ?? '');
  const [note, setNote] = useState(p?.note ?? '');
  const [checked, setChecked] = useState(!!p?.contactCheckedAt);
  const r = useRun();
  const kind = ([k, text]: (typeof KINDS)[number]) => (
    <label key={k} className="chk"><input type="checkbox" checked={kinds.includes(k)} onChange={(e) => setKinds(e.target.checked ? [...kinds, k] : kinds.filter((x) => x !== k))} /> {text}</label>
  );
  // Сменили телефон или часы — старая проверка больше не действует, её ставят заново.
  const contact = (set: (v: string) => void) => (v: string) => { set(v); setChecked(false); };
  const body = () => ({ title: title.trim(), kinds, phone: phone.trim() || null, hours: hours.trim() || null, note: note.trim() || null,
    sections: list(sections), contactChecked: checked && !!phone.trim() });
  const save = () => r.run(() => (p ? partners.update(p.id, body()) : partners.create(body())), () => onSaved(`Сохранено: ${title.trim()}`));
  return (
    <div className="form pform">
      <label>Название<input maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus /></label>
      <fieldset className="kinds"><legend>Чем занимается</legend>{KINDS.map(kind)}</fieldset>
      {!kinds.length && <div className="dim">Не отмечено: функция не подтверждена, управляющей не считаем.</div>}
      <div className="two">
        <label>Телефон для жителей<input maxLength={200} inputMode="tel" value={phone} onChange={(e) => contact(setPhone)(e.target.value)} placeholder="можно заполнить позже" /></label>
        <label>Когда отвечают<input maxLength={200} value={hours} onChange={(e) => contact(setHours)(e.target.value)} /></label>
      </div>
      <label className="chk"><input type="checkbox" checked={checked} disabled={!phone.trim()} onChange={(e) => setChecked(e.target.checked)} /> Телефон проверен, его можно давать жителям</label>
      <label>Разделы СТЭК с её домами, через запятую<input value={sections} onChange={(e) => setSections(e.target.value)} placeholder="Например, Район 2" /></label>
      <label>Заметка для сотрудников<input maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <div className="row2"><button className="btn sm main" disabled={r.busy || !title.trim()} onClick={() => void save()}>Сохранить</button><button className="btn sm" onClick={onBack}>Отмена</button></div>
    </div>
  );
}
