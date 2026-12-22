import { useState } from 'react';
import { stek, type OrgSettings } from '../../api/stek';
import { useRun } from '../tasks/actions/useRun';

type Key = 'houseChatReporters' | 'houseChatHazardReporters' | 'houseChatWindowMinutes' | 'houseChatDailyTasks';
const FIELDS: { key: Key; title: string; min: number; max: number; def: number }[] = [
  { key: 'houseChatReporters', title: 'Жителей для заявки', min: 2, max: 50, def: 3 },
  { key: 'houseChatHazardReporters', title: 'Жителей при опасности', min: 1, max: 50, def: 2 },
  { key: 'houseChatWindowMinutes', title: 'За сколько минут', min: 15, max: 1440, def: 120 },
  { key: 'houseChatDailyTasks', title: 'Заявок из чата в сутки, не больше', min: 1, max: 50, def: 3 },
];

// Пороги домовых чатов: когда жалобы из чата становятся заявкой.
export function ChatLimits({ s, onSaved }: { s: OrgSettings; onSaved: (t: string) => void }) {
  const [v, setV] = useState(() => Object.fromEntries(FIELDS.map((f) => [f.key, String(s[f.key] ?? f.def)])) as Record<Key, string>);
  const r = useRun();
  const bad = FIELDS.find((f) => !/^\d+$/.test(v[f.key]) || Number(v[f.key]) < f.min || Number(v[f.key]) > f.max);
  const changed = FIELDS.filter((f) => Number(v[f.key]) !== (s[f.key] ?? f.def));
  const save = () => r.run(() => stek.setSettings(Object.fromEntries(changed.map((f) => [f.key, Number(v[f.key])]))), () => onSaved('Пороги домовых чатов сохранены'));
  return (
    <form className="form inline limits" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {FIELDS.map((f) => <label key={f.key}>{f.title}<input className="n" inputMode="numeric" value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value.trim() })} /></label>)}
      {changed.length > 0 && <button className="btn sm main" disabled={r.busy || !!bad}>Сохранить</button>}
      {bad && <p className="t-late" role="alert">{bad.title}: от {bad.min} до {bad.max}</p>}
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
    </form>
  );
}
