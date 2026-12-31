import { useMemo, useState } from 'react';
import type { Task } from '../../../api/types';
import type { TasksState } from '../useTasks';
import { actions } from './run';
import { useRun } from './useRun';

/** Житель сказал сразу о двух бедах: вторая уходит отдельной заявкой. Адрес, телефон и время обращения переносит ядро. */
export function Split({ t, st, onDone, onBack }: { t: Task; st: TasksState; onDone: (text: string) => void; onBack: () => void }) {
  const [q, setQ] = useState('');
  const [wt, setWt] = useState('');
  const [text, setText] = useState('');
  const r = useRun(() => void st.tasks.reload());
  const types = useMemo(() => (st.dir.data?.workTypes ?? []).filter((w) => !w.notification && w.title.toLowerCase().includes(q.toLowerCase().trim())), [st.dir.data, q]);
  const ready = !!wt && !!text.trim();
  const go = () => {
    let number = 0;
    void r.run(async (k) => { number = await actions.split(t, k, wt, text.trim()); }, () => onDone(`Создана заявка №${number}, связана с №${t.number}`));
  };
  return (
    <>
      <b>Вторая неисправность из этого обращения</b>
      <div className="pickwt">
        <input placeholder="Найти вид работ" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Найти вид работ" />
        <div className="chips">
          {types.slice(0, q ? 12 : 6).map((w) => <button key={w.id} className={wt === w.id ? 'on' : ''} onClick={() => setWt(w.id)}>{w.title}</button>)}
          {!types.length && <span className="dim">Ничего не нашлось</span>}
        </div>
      </div>
      <textarea rows={2} maxLength={2000} placeholder="Что именно не так" aria-label="Что именно не так" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="dim">Адрес, телефон и время обращения перейдут в новую заявку. Жителю ничего не отправится.</div>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <div className="row">
        <button className="btn main" disabled={!ready || r.busy} onClick={go}>{!wt ? 'Выберите вид работ' : 'Создать вторую заявку'}</button>
        <button className="btn" onClick={onBack}>Назад</button>
      </div>
    </>
  );
}
