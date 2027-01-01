import { useState } from 'react';
import { unsure } from '../../../api/errors';
import { reports, type CurrentWork, type TaskReport } from '../../../api/reports';
import { useRun } from '../actions/useRun';
import { Recheck } from './Recheck';
import { acceptEffect, asksCurrentWork } from './text';

type Mode = 'accept' | 'reject' | 'opinion' | 'recheck' | null;
interface Props { r: TaskReport; onDone: (text: string) => void; onStale: () => void }

function TextForm({ title, hint, button, max, danger, busy, onSend, onBack }: {
  title: string; hint: string; button: string; max: number; danger?: boolean; busy: boolean; onSend: (text: string) => void; onBack: () => void;
}) {
  const [text, setText] = useState('');
  return <>
    <b>{title}</b>
    <textarea rows={3} maxLength={max} placeholder={hint} aria-label={title} value={text} onChange={(e) => setText(e.target.value)} />
    <div className="row">
      <button className={`btn main${danger ? ' danger' : ''}`} disabled={text.trim().length < 3 || busy} onClick={() => onSend(text.trim())}>{button}</button>
      <button className="btn" onClick={onBack}>Назад</button>
    </div>
  </>;
}

const CHOICE: [CurrentWork, string][] = [['close', 'Закрыть заявку этим отчётом'], ['continue', 'Принять, работа продолжается']];

function Accept({ r, busy, onSend, onBack }: { r: TaskReport; busy: boolean; onSend: (w?: CurrentWork) => void; onBack: () => void }) {
  const asks = asksCurrentWork(r);
  const [work, setWork] = useState<CurrentWork | null>(null);
  return <>
    <b>{acceptEffect(r)}</b>
    {asks && <div className="opts" role="radiogroup" aria-label="Что с работой нынешнего исполнителя">
      {CHOICE.map(([k, title]) => <label key={k}><input type="radio" name="current" checked={work === k} onChange={() => setWork(k)} /> {title}</label>)}
    </div>}
    <div className="row">
      <button className="btn main" disabled={busy || (asks && !work)} onClick={() => onSend(asks && work ? work : undefined)}>Принять отчёт</button>
      <button className="btn" onClick={onBack}>Назад</button>
    </div>
  </>;
}

/** Решение по отчёту. Какие кнопки показать, говорит ядро (`allowed`): своих правил у панели нет. */
export function Decide({ r, onDone, onStale }: Props) {
  const [mode, setMode] = useState<Mode>(null);
  const q = useRun();
  const can = (a: TaskReport['allowed'][number]) => r.allowed.includes(a);
  const go = (fn: (key: string) => Promise<unknown>, text: string) => q.run(async (key) => {
    try { await fn(key); } catch (e) {
      // Отчёт или заявку успели изменить: показываем свежее, решение человек принимает заново.
      if (!unsure(e)) onStale();
      throw e;
    }
  }, () => { setMode(null); onDone(text); });
  const back = () => { q.clear(); setMode(null); };
  if (!(['accept', 'reject', 'opinion', 'take_over', 'recheck'] as const).some(can)) return null;
  return (
    <div className="foot">
      {q.error && <div className="note" role="alert">{q.error}</div>}
      {mode === 'accept' && can('accept') && <Accept r={r} busy={q.busy} onBack={back} onSend={(w) => void go((k) => reports.accept(r.id, k, w), 'Отчёт принят')} />}
      {mode === 'reject' && can('reject') && <TextForm title="Почему отчёт не принят" hint="Работник увидит причину и сможет прислать исправленный отчёт" button="Не принимать" max={500} danger busy={q.busy} onBack={back}
        onSend={(t) => void go((k) => reports.reject(r.id, k, t), 'Отчёт не принят')} />}
      {mode === 'opinion' && can('opinion') && <TextForm title="Заключение" hint="Его увидит начальник, когда будет решать" button="Сохранить" max={1000} busy={q.busy} onBack={back}
        onSend={(t) => void go((k) => reports.opinion(r.id, k, t), 'Заключение сохранено')} />}
      {mode === 'recheck' && can('recheck') && <Recheck r={r} busy={q.busy} onBack={back}
        onSend={(who, note) => void go((k) => reports.recheck(r.id, k, who, note), 'Назначена повторная проверка')} />}
      {!mode && <>
        {(can('accept') || can('reject')) && <div className="row">
          {can('accept') && <button className="btn main" onClick={() => setMode('accept')}>Принять отчёт</button>}
          {can('reject') && <button className="btn" onClick={() => setMode('reject')}>Не принимать</button>}
        </div>}
        {can('recheck') && <button className="btn" onClick={() => setMode('recheck')}>Повторная проверка</button>}
        {can('take_over') && <button className="btn" disabled={q.busy} onClick={() => void go((k) => reports.takeOver(r.id, k), 'Отчёт взят на разбор')}>Забрать на разбор</button>}
        {can('opinion') && <button className="btn" onClick={() => setMode('opinion')}>{r.opinion ? 'Изменить заключение' : 'Написать заключение'}</button>}
      </>}
    </div>
  );
}
