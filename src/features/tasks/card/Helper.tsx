import { useEffect, useState } from 'react';
import { api } from '../../../api/client';
import type { components } from '../../../api/schema.d';
import type { Task } from '../../../api/types';
import { useRun } from '../actions/useRun';

type Suggestion = components['schemas']['AiSuggestion'];

function One({ s, onDone }: { s: Suggestion; onDone: (text: string) => void }) {
  const r = useRun();
  const decide = (decision: 'accept' | 'reject') => r.run(async () => {
    const res = await api.POST('/ai/suggestions/{suggestionId}/decision', { params: { path: { suggestionId: s.id } }, body: { decision } });
    if (res.error || !res.data) throw res.error;
    if (res.data.status === 'outdated') throw { code: 'suggestion_outdated', message: '' };
  }, () => onDone(decision === 'accept' ? 'Подсказка принята' : 'Подсказка отклонена'));
  return (
    <div className="hint">
      <b>{s.title}</b>
      <p>{s.text}</p>
      {s.reason && <p className="dim small">{s.reason}</p>}
      {r.error && <small className="t-late" role="alert">{r.error}</small>}
      <span className="row2">
        <button className="btn sm main" disabled={r.busy} onClick={() => void decide('accept')}>{s.acceptLabel}</button>
        <button className="btn sm" disabled={r.busy} onClick={() => void decide('reject')}>{s.rejectLabel}</button>
      </span>
    </div>
  );
}

// Подсказки помощника к заявке. Пока галочка «Подсказки помощника» выключена, ядро отдаёт пустой список — блока нет.
export function Helper({ t, onDone }: { t: Task; onDone: () => void }) {
  const [items, setItems] = useState<Suggestion[]>([]);
  const [said, setSaid] = useState('');
  useEffect(() => {
    let live = true;
    void api.GET('/tasks/{taskId}/ai-suggestions', { params: { path: { taskId: t.id } } }).then((r) => { if (live && r.data) setItems(r.data.items); });
    return () => { live = false; };
  }, [t.id, t.version]);
  if (!items.length) return said ? <p className="okmsg" role="status">{said}</p> : null;
  return (
    <div className="hints">
      <h3>Подсказка помощника</h3>
      {items.map((s) => <One key={s.id} s={s} onDone={(x) => { setItems(items.filter((i) => i.id !== s.id)); setSaid(x); onDone(); }} />)}
    </div>
  );
}
