import { useState } from 'react';
import type { Task } from '../../../api/types';
import type { Can } from '../../../app/rights';
import type { TasksState } from '../useTasks';
import { actions, type FieldResult } from './run';
import { useRun } from './useRun';

interface Props { t: Task; st: TasksState; onDone: (text: string) => void }

/** Заявка назначена на самого вошедшего, и право выполнять у него есть. Чужую работу за человека не отмечаем. */
export const canWork = (t: Task, can: Can): boolean =>
  !t.quiet && (t.status === 'assigned' || t.status === 'in_progress') && can.self(t.assigneeId) && can.task('tasks.complete', t);

/** «Начать работу» и «Выполнить» у своей заявки. */
export function OwnWork({ t, st, onDone, onComplete }: Props & { onComplete: () => void }) {
  const r = useRun(() => void st.tasks.reload());
  const started = t.status === 'in_progress';
  return (
    <>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      {!started && <button className="btn main" disabled={r.busy} onClick={() => void r.run((k) => actions.start(t, k), () => onDone('Работа начата'))}>Начать работу</button>}
      <button className={started ? 'btn main' : 'btn'} disabled={r.busy} onClick={onComplete}>Выполнить</button>
    </>
  );
}

type Work = NonNullable<Task['fieldWork']>;
interface Field { outcome: FieldResult['outcome'] | ''; meter: string; seal: string }

/** Чего не хватает электромонтёру: ядро без этого не примет. */
const lacks = (w: Work, f: Field): string => {
  if (!f.outcome) return 'Выберите результат';
  if (f.outcome !== 'done') return '';
  if (w.requires.meterReading && !f.meter.trim()) return 'Укажите показания счётчика';
  return w.requires.sealNumber && !f.seal.trim() ? 'Укажите номер пломбы' : '';
};

function FieldForm({ work, f, set }: { work: Work; f: Field; set: (f: Field) => void }) {
  return (
    <>
      <div className="opts" role="radiogroup" aria-label="Результат">
        {work.outcomes.map((o) => <label key={o.code}><input type="radio" name="outcome" checked={f.outcome === o.code} onChange={() => set({ ...f, outcome: o.code })} /> {o.label}</label>)}
      </div>
      <input inputMode="decimal" maxLength={14} placeholder="Показания счётчика" aria-label="Показания счётчика" value={f.meter} onChange={(e) => set({ ...f, meter: e.target.value })} />
      {work.requires.sealNumber && <input maxLength={40} placeholder="Номер пломбы" aria-label="Номер пломбы" value={f.seal} onChange={(e) => set({ ...f, seal: e.target.value })} />}
    </>
  );
}

const report = (w: Work, f: Field, note: string) => [w.outcomes.find((o) => o.code === f.outcome)?.label, note].filter(Boolean).join('. ');

/** Что сделано. Дальше работу проверяет другой ответственный. */
export function Complete({ t, st, onDone, onBack }: Props & { onBack: () => void }) {
  const work = t.fieldWork;
  const [note, setNote] = useState('');
  const [f, setF] = useState<Field>({ outcome: '', meter: '', seal: '' });
  const r = useRun(() => void st.tasks.reload());
  const text = note.trim();
  const problem = work ? lacks(work, f) : text ? '' : 'Напишите, что сделано';
  const send = (key: string) => work && f.outcome
    ? actions.complete(t, key, report(work, f, text), { outcome: f.outcome, ...(f.meter.trim() && { meterReading: f.meter.trim() }), ...(f.seal.trim() && { sealNumber: f.seal.trim() }) })
    : actions.complete(t, key, text);
  return (
    <>
      <b>Работа выполнена</b>
      {work && <FieldForm work={work} f={f} set={setF} />}
      <textarea rows={3} maxLength={1900} placeholder={work ? 'Комментарий (необязательно)' : 'Что сделано'} aria-label="Что сделано" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="dim">{problem || 'Результат проверит начальник участка или его заместитель. Свою работу принять нельзя.'}</div>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <div className="row">
        <button className="btn main" disabled={!!problem || r.busy} onClick={() => void r.run(send, () => onDone('Отмечено выполненным, ждёт проверки'))}>Отправить отчёт</button>
        <button className="btn" onClick={onBack}>Назад</button>
      </div>
    </>
  );
}
