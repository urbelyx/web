import { useState } from 'react';
import { admin } from '../../api/admin';
import type { Person } from '../../api/types';
import { useRun } from '../tasks/actions/useRun';
import { shiftTimes } from './shifts';

const iso = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// Добавить смену: кто, день, с какого и до какого часа. Смена через полночь — «до» меньше «с».
export function AddShift({ serviceId, people, from, onDone }: { serviceId: string; people: Person[]; from: number; onDone: () => void }) {
  const staff = people.filter((p) => p.active && p.memberships.some((m) => m.serviceId === serviceId));
  const [who, setWho] = useState(staff[0]?.id ?? '');
  const [date, setDate] = useState(() => iso(Math.max(from, Date.now())));
  const [start, setStart] = useState('08:00');
  const [end, setEnd] = useState('20:00');
  const r = useRun();
  const add = () => { const [a, b] = shiftTimes(date, start, end); return r.run(() => admin.addShift(serviceId, who, a, b), onDone); };
  return (
    <section className="box pad" aria-label="Добавить смену">
        <h2>Добавить смену</h2>
        {!staff.length ? <div className="note">В этой службе нет сотрудников. Добавьте их в разделе «Сотрудники».</div> : (
          <div className="form inline">
            <label>Кто<select value={who} onChange={(e) => setWho(e.target.value)}>{staff.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <label>День<input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
            <div className="two">
              <label>С<input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></label>
              <label>До<input type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></label>
            </div>
            {end <= start && <div className="dim">Смена закончится на следующий день.</div>}
            {r.error && <div className="note" role="alert">{r.error}</div>}
            <button className="btn main" disabled={!who || !date || r.busy} onClick={() => void add()}>Добавить</button>
          </div>
        )}
    </section>
  );
}
