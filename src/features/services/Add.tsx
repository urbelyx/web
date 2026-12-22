import { useState } from 'react';
import { admin } from '../../api/admin';
import type { Service } from '../../api/types';
import { useRun } from '../tasks/actions/useRun';

type Saved = (text: string) => void;

/** Код вида работ человеку не нужен: ядру хватает уникального. */
const newCode = () => `w_${Date.now().toString(36)}`;

export function AddService({ onSaved }: { onSaved: Saved }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [phone, setPhone] = useState('');
  const r = useRun();
  if (!open) return <button className="btn sm" onClick={() => setOpen(true)}>Добавить службу</button>;
  const save = () => r.run(() => admin.createService({ title: title.trim(), deliveryMode: 'manual', phone: phone.trim() || null }), () => {
    onSaved(`Служба «${title.trim()}» добавлена. Заявки в неё доходят в очередь, порядок можно поменять в строке службы.`);
    setOpen(false); setTitle(''); setPhone('');
  });
  return (
    <div className="addrow">
      <input aria-label="Название новой службы" placeholder="Например, ЖЭУ № 4" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
      <input aria-label="Телефон новой службы" placeholder="Телефон, если есть" inputMode="tel" maxLength={32} value={phone} onChange={(e) => setPhone(e.target.value)} />
      <button className="btn sm main" disabled={r.busy || !title.trim()} onClick={() => void save()}>Добавить</button>
      <button className="btn sm" onClick={() => setOpen(false)}>Отмена</button>
      {r.error && <span className="t-late">{r.error}</span>}
    </div>
  );
}

export function AddWorkType({ services, onSaved }: { services: Service[]; onSaved: Saved }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('72');
  const [svc, setSvc] = useState('');
  const r = useRun();
  if (!open) return <button className="btn sm" onClick={() => setOpen(true)}>Добавить вид работ</button>;
  const dueMin = Math.round(Number(due) * 60);
  const ok = !!title.trim() && dueMin >= 1 && dueMin <= 525600;
  const save = () => r.run(() => admin.createWorkType({ code: newCode(), title: title.trim(), dueMinutes: dueMin, ...(svc ? { serviceId: svc } : {}) }), () => {
    onSaved(`Вид работ «${title.trim()}» добавлен.`);
    setOpen(false); setTitle(''); setDue('72'); setSvc('');
  });
  return (
    <div className="addrow">
      <input aria-label="Название вида работ" placeholder="Например, Нет отопления" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus />
      <label>Срок <input className="n" aria-label="Срок нового вида работ, часов" inputMode="decimal" value={due} onChange={(e) => setDue(e.target.value)} /> ч</label>
      <select aria-label="Служба нового вида работ" value={svc} onChange={(e) => setSvc(e.target.value)}>
        <option value="">по дому (ЖЭУ участка)</option>
        {services.filter((s) => !s.isDefault).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
      </select>
      <button className="btn sm main" disabled={r.busy || !ok} onClick={() => void save()}>Добавить</button>
      <button className="btn sm" onClick={() => setOpen(false)}>Отмена</button>
      {r.error && <span className="t-late">{r.error}</span>}
    </div>
  );
}
