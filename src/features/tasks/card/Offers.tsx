import { useEffect, useState } from 'react';
import { offers, type TaskOffer } from '../../../api/offers';
import type { Task } from '../../../api/types';
import { useRun } from '../actions/useRun';
import { COMPLEXITY, dispatchText, offerText } from '../dispatch';
import { isActive } from '../model';

// Кому предложена заявка и что ответили. Назначить вручную можно в любой момент — предложения исчезнут сами.
export function Offers({ t, now }: { t: Task; now: number }) {
  const [items, setItems] = useState<TaskOffer[]>([]);
  const d = t.dispatch;
  const mark = d ? `${d.state}:${d.pending}:${d.reason ?? ''}` : '';
  useEffect(() => {
    if (!mark) return;
    let live = true;
    offers.ofTask(t.id).then((x) => { if (live) setItems(x); }, () => { if (live) setItems([]); });
    return () => { live = false; };
  }, [t.id, t.version, mark]);
  if (!d) return null;
  const head = dispatchText(d, now);
  if (!head && !items.length) return null;
  return (
    <div className="hist" aria-label="Подбор исполнителя">
      <h3>Подбор исполнителя</h3>
      {head && <div className="line"><span>{head[0]!.toUpperCase() + head.slice(1)}</span></div>}
      {items.map((o) => <div className="line offer" key={o.personId}><span>{o.personName}</span><span className="who">{offerText(o, now)}</span></div>)}
    </div>
  );
}

// Сложность берётся из вида работ; диспетчер или начальник поправляет её у одной заявки.
export function Complexity({ t, canEdit, onDone }: { t: Task; canEdit: boolean; onDone: () => void }) {
  const r = useRun();
  if (!t.complexity) return null;
  const from = t.complexityManual ? 'поправлена вручную' : 'по виду работ';
  if (!canEdit || !isActive(t)) return <p className="dim small">Сложность: {COMPLEXITY[t.complexity]}, {from}</p>;
  const set = (v: string) => void r.run((key) => offers.setComplexity(t.id, v ? Number(v) : null, key), onDone);
  return (
    <div className="cx">
      <label>Сложность <select className="sel" aria-label="Сложность заявки" disabled={r.busy} value={t.complexityManual ? String(t.complexity) : ''} onChange={(e) => set(e.target.value)}>
        <option value="">{t.complexityManual ? 'как у вида работ' : `${COMPLEXITY[t.complexity]}, как у вида работ`}</option>
        {[1, 2, 3].map((n) => <option key={n} value={n}>{COMPLEXITY[n]}</option>)}
      </select></label>
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
    </div>
  );
}
