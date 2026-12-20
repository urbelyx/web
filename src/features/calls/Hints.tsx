import { useState } from 'react';
import { stek, unchanged, type TopicHint } from '../../api/stek';
import type { WorkType } from '../../api/types';
import { useRun } from '../tasks/actions/useRun';
import { Foot } from './Topics';

type Row = TopicHint & { k: number };
let seq = 0;
const withKeys = (items: TopicHint[]): Row[] => items.map((x) => ({ ...x, k: ++seq }));
const plain = (rows: Row[]): TopicHint[] => rows.map((x) => ({ pattern: x.pattern, label: x.label, workTypeId: x.workTypeId || null }));

function Check({ types }: { types: WorkType[] }) {
  const [text, setText] = useState('');
  const [wt, setWt] = useState('');
  const [res, setRes] = useState<string | null | undefined>(undefined);
  const r = useRun();
  const go = () => r.run(async () => setRes(await stek.check(text.trim(), wt || null)), () => undefined);
  return (
    <div className="box pad">
      <h2>Проверить текст оператора</h2>
      <div className="form inline">
        <label style={{ flex: 1 }}>Текст, как пишет оператор<input value={text} maxLength={2000} placeholder="например: теч. батар. в под." onChange={(e) => { setText(e.target.value); setRes(undefined); }} /></label>
        <label>Вид работ звонка<select value={wt} onChange={(e) => { setWt(e.target.value); setRes(undefined); }}><option value="">любой</option>{types.map((w) => <option key={w.id} value={w.id}>{w.title}</option>)}</select></label>
        <button className="btn" disabled={!text.trim() || r.busy} onClick={() => void go()}>Проверить</button>
      </div>
      {res !== undefined && <p className="checkres">{res ? <>Уточнение: <b>{res}</b></> : 'Не распознано: заголовок останется без уточнения.'}</p>}
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      <p className="dim small">Проверяются сохранённые правила.</p>
    </div>
  );
}

function HintRow({ x, i, last, types, set, move, drop }: { x: Row; i: number; last: boolean; types: WorkType[];
  set: (p: Partial<TopicHint>) => void; move: (d: -1 | 1) => void; drop: () => void }) {
  return (
    <tr>
      <td className="no">{i + 1}</td>
      <td><input className="wide" aria-label={`Образец правила ${i + 1}`} maxLength={300} value={x.pattern} onChange={(e) => set({ pattern: e.target.value })} /></td>
      <td><input className="wide" aria-label={`Уточнение правила ${i + 1}`} maxLength={80} value={x.label} onChange={(e) => set({ label: e.target.value })} /></td>
      <td>
        <select aria-label={`Вид работ правила ${i + 1}`} value={x.workTypeId ?? ''} onChange={(e) => set({ workTypeId: e.target.value || null })}>
          <option value="">любой</option>{types.map((w) => <option key={w.id} value={w.id}>{w.title}</option>)}
        </select>
      </td>
      <td className="ops">
        <button className="lnk" aria-label={`Поднять правило ${i + 1}`} disabled={i === 0} onClick={() => move(-1)}>↑</button>
        <button className="lnk" aria-label={`Опустить правило ${i + 1}`} disabled={last} onClick={() => move(1)}>↓</button>
        <button className="lnk" onClick={drop}>Убрать</button>
      </td>
    </tr>
  );
}

// «Сокращения»: как расшифровать ручную тему оператора («теч. бат.») в уточнение к заголовку заявки.
// Правила проверяются сверху вниз, берётся первое совпавшее. Текст оператора не меняется.
export function Hints({ saved, types, onSaved }: { saved: TopicHint[]; types: WorkType[]; onSaved: (t: string) => void }) {
  const [rows, setRows] = useState(() => withKeys(saved));
  const r = useRun();
  const dirty = JSON.stringify(plain(rows)) !== JSON.stringify(plain(withKeys(saved)));
  const set = (i: number, p: Partial<TopicHint>) => setRows(rows.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const move = (i: number, d: -1 | 1) => { const n = [...rows]; [n[i], n[i + d]] = [n[i + d]!, n[i]!]; setRows(n); };
  const empty = rows.some((x) => !x.pattern.trim() || !x.label.trim());
  const save = () => r.run(async () => {
    await unchanged(stek.hints, saved);
    await stek.setHints(plain(rows).map((x) => ({ ...x, pattern: x.pattern.trim(), label: x.label.trim() })));
  },
    () => onSaved('Сокращения сохранены. Действуют для новых звонков'));
  return (
    <>
      <Check types={types} />
      <div className="box">
        <h1 className="h">Сокращения операторов<span className="dim"> · {rows.length}</span></h1>
        <p className="hint">Образец ищется в тексте без учёта регистра, «ё» = «е». Знак | значит «или», точка — любой знак. Правила идут сверху вниз: срабатывает первое.</p>
        <table className="hints">
          <thead><tr><th style={{ width: 44 }}>№</th><th>Образец</th><th style={{ width: 260 }}>Уточнение к заголовку</th><th style={{ width: 200 }}>Вид работ</th><th style={{ width: 150 }} /></tr></thead>
          <tbody>
            {rows.map((x, i) => <HintRow key={x.k} x={x} i={i} last={i === rows.length - 1} types={types}
              set={(p) => set(i, p)} move={(d) => move(i, d)} drop={() => setRows(rows.filter((_, j) => j !== i))} />)}
          </tbody>
        </table>
        <div className="addrow"><button className="btn sm" disabled={rows.length >= 500} onClick={() => setRows([...rows, ...withKeys([{ pattern: '', label: '', workTypeId: null }])])}>Добавить правило</button></div>
        {empty && dirty && <p className="hint t-late">У каждого правила должны быть образец и уточнение.</p>}
        <Foot dirty={dirty && !empty} busy={r.busy} error={r.error} onSave={() => void save()} onReset={() => setRows(withKeys(saved))} />
      </div>
    </>
  );
}
