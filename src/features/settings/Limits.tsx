import { useState } from 'react';
import { stek, type OrgSettings } from '../../api/stek';
import { useRun } from '../tasks/actions/useRun';

type Key = 'handoverMinutes' | 'handoverEmergencyMinutes' | 'houseChatReporters' | 'houseChatHazardReporters' | 'houseChatWindowMinutes' | 'houseChatDailyTasks';
interface Field { key: Key; title: string; min: number; max: number; def: number }
export const HANDOVER: Field[] = [
  { key: 'handoverMinutes', title: 'Обычная заявка, минут', min: 5, max: 1440, def: 30 },
  { key: 'handoverEmergencyMinutes', title: 'Возможная авария, минут', min: 1, max: 240, def: 10 },
];
export const CHATS: Field[] = [
  { key: 'houseChatReporters', title: 'Жителей для заявки', min: 2, max: 50, def: 3 },
  { key: 'houseChatHazardReporters', title: 'Жителей при опасности', min: 1, max: 50, def: 2 },
  { key: 'houseChatWindowMinutes', title: 'За сколько минут', min: 15, max: 1440, def: 120 },
  { key: 'houseChatDailyTasks', title: 'Заявок из чата в сутки, не больше', min: 1, max: 50, def: 3 },
];

/** Числовые правила: сроки ответа на передачу, пороги домовых чатов. */
export function Limits({ s, fields, title, said, onSaved }: { s: OrgSettings; fields: Field[]; title: string; said: string; onSaved: (t: string) => void }) {
  const [v, setV] = useState(() => Object.fromEntries(fields.map((f) => [f.key, String(s[f.key] ?? f.def)])) as Record<string, string>);
  const r = useRun();
  const bad = fields.find((f) => !/^\d+$/.test((v[f.key] ?? '')) || Number((v[f.key] ?? '')) < f.min || Number((v[f.key] ?? '')) > f.max);
  const changed = fields.filter((f) => Number((v[f.key] ?? '')) !== (s[f.key] ?? f.def));
  const save = () => r.run(() => stek.setSettings(Object.fromEntries(changed.map((f) => [f.key, Number((v[f.key] ?? ''))]))), () => onSaved(said));
  return (
    <form className="form inline limits" aria-label={title} onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {fields.map((f) => <label key={f.key}>{f.title}<input className="n" inputMode="numeric" value={v[f.key] ?? ''} onChange={(e) => setV({ ...v, [f.key]: e.target.value.trim() })} /></label>)}
      {changed.length > 0 && <button className="btn sm main" disabled={r.busy || !!bad}>Сохранить</button>}
      {bad && <p className="t-late" role="alert">{bad.title}: от {bad.min} до {bad.max}</p>}
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
    </form>
  );
}
