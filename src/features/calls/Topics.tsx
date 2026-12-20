import { useState } from 'react';
import { stek, unchanged, type TopicCode, type UnknownTopic } from '../../api/stek';
import type { WorkType } from '../../api/types';
import { useRun } from '../tasks/actions/useRun';

const when = (iso: string) => new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function WtSelect({ value, types, onChange, label }: { value: string; types: WorkType[]; onChange: (v: string) => void; label: string }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">— выберите вид работ —</option>
      {types.map((w) => <option key={w.id} value={w.id}>{w.title}</option>)}
    </select>
  );
}

function Unknown({ items, types, taken, onAdd }: { items: UnknownTopic[]; types: WorkType[]; taken: Set<string>; onAdd: (t: TopicCode) => void }) {
  const [pick, setPick] = useState<Record<string, string>>({});
  const left = items.filter((u) => !taken.has(u.topicCode));
  if (left.length === 0) return <p className="hint">Неизвестных тем нет: каждый звонок получил вид работ.</p>;
  return (
    <table>
      <thead><tr><th>Тема в СТЭК</th><th style={{ width: 150 }}>Звонков</th><th style={{ width: 280 }}>Вид работ</th><th style={{ width: 120 }} /></tr></thead>
      <tbody>
        {left.map((u) => (
          <tr key={u.topicCode}>
            <td><b>{u.topicText ?? u.topicCode}</b><small>код {u.topicCode} · последний {when(u.lastAt)}</small></td>
            <td>{u.calls}{u.openTasks > 0 && <small className="t-late">ждут разбора: {u.openTasks}</small>}</td>
            <td><WtSelect label={`Вид работ для темы ${u.topicCode}`} value={pick[u.topicCode] ?? ''} types={types} onChange={(v) => setPick({ ...pick, [u.topicCode]: v })} /></td>
            <td>{pick[u.topicCode] && <button className="btn sm" onClick={() => onAdd({ connector: u.connector, topicCode: u.topicCode, workTypeId: pick[u.topicCode]! })}>Добавить</button>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// «Темы»: тема звонка в СТЭК → вид работ. Сохранение сразу разбирает открытые заявки без вида работ.
export function Topics({ saved, unknown, types, onSaved }: { saved: TopicCode[]; unknown: UnknownTopic[]; types: WorkType[]; onSaved: (t: string) => void }) {
  const [items, setItems] = useState(saved);
  const r = useRun();
  const dirty = JSON.stringify(items) !== JSON.stringify(saved);
  const set = (i: number, workTypeId: string) => setItems(items.map((x, j) => (j === i ? { ...x, workTypeId } : x)));
  const save = () => r.run(async () => {
    await unchanged(stek.topics, saved);
    const n = await stek.setTopics(items.filter((x) => x.workTypeId));
    onSaved(n > 0 ? `Темы сохранены. Разобрано заявок: ${n}` : 'Темы сохранены');
  }, () => undefined);
  const taken = new Set(items.map((x) => x.topicCode));
  return (
    <>
      <div className="box">
        <h1 className="h">Новые темы</h1>
        <p className="hint">Темы звонков, для которых не выбран вид работ. Такие заявки попадают диспетчеру в «Нужен человек».</p>
        <Unknown items={unknown} types={types} taken={taken} onAdd={(t) => setItems([...items, t])} />
      </div>
      <div className="box">
        <h1 className="h">Темы СТЭК и виды работ<span className="dim"> · {items.length}</span></h1>
        <p className="hint">По теме звонка программа ставит вид работ, а от него — срок и службу.</p>
        <table>
          <thead><tr><th>Тема в СТЭК</th><th style={{ width: 280 }}>Вид работ</th><th style={{ width: 120 }} /></tr></thead>
          <tbody>
            {items.map((x, i) => (
              <tr key={`${x.connector}:${x.topicCode}`}>
                <td><b>{x.topicCode}</b></td>
                <td><WtSelect label={`Вид работ для темы ${x.topicCode}`} value={x.workTypeId} types={types} onChange={(v) => set(i, v)} /></td>
                <td><button className="lnk" onClick={() => setItems(items.filter((_, j) => j !== i))}>Убрать</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        <Foot dirty={dirty} busy={r.busy} error={r.error} onSave={() => void save()} onReset={() => setItems(saved)} />
      </div>
    </>
  );
}

export function Foot({ dirty, busy, error, onSave, onReset }: { dirty: boolean; busy: boolean; error: string; onSave: () => void; onReset: () => void }) {
  if (!dirty && !error) return null;
  return (
    <div className="savebar">
      {error && <span className="t-late" role="alert">{error}</span>}
      {dirty && <><button className="btn" disabled={busy} onClick={onReset}>Отменить изменения</button><button className="btn main" disabled={busy} onClick={onSave}>Сохранить</button></>}
    </div>
  );
}
