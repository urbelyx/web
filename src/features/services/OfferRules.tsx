import { useState } from 'react';
import { admin } from '../../api/admin';
import type { OfferRules as Rules } from '../../api/offers';
import type { Service } from '../../api/types';
import { useRun } from '../tasks/actions/useRun';

const FIELDS: { key: keyof Rules; title: string; min: number; max: number }[] = [
  { key: 'count', title: 'Скольким предлагать сразу', min: 1, max: 10 },
  { key: 'widenMinutes', title: 'Предложить остальным через, мин', min: 1, max: 240 },
  { key: 'alertMinutes', title: 'Сообщить руководителю через, мин', min: 2, max: 480 },
  { key: 'minShiftMinutes', title: 'До конца смены не меньше, мин', min: 0, max: 720 },
  { key: 'maxPending', title: 'Предложений одному, не больше', min: 1, max: 20 },
];

// Как заявка предлагается дежурным этой службы. Минуты считаются от первого предложения.
export function OfferRules({ s, onSaved }: { s: Service; onSaved: (t: string) => void }) {
  const now = s.offers!;
  const [v, setV] = useState(() => Object.fromEntries(FIELDS.map((f) => [f.key, String(now[f.key])])) as Record<keyof Rules, string>);
  const r = useRun();
  const bad = FIELDS.find((f) => !/^\d+$/.test(v[f.key]) || Number(v[f.key]) < f.min || Number(v[f.key]) > f.max);
  const next = Object.fromEntries(FIELDS.map((f) => [f.key, Number(v[f.key])])) as unknown as Rules;
  const order = !bad && next.alertMinutes <= next.widenMinutes;
  const dirty = FIELDS.some((f) => v[f.key] !== String(now[f.key]));
  const save = () => r.run(() => admin.updateService(s.id, { offers: next }), () => onSaved(`Сохранено: ${s.title}`));
  return (
    <form className="form inline limits" aria-label={`Предложение заявок: ${s.title}`} onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <p><b>{s.title}</b></p>
      {FIELDS.map((f) => <label key={f.key}>{f.title}<input className="n" inputMode="numeric" value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value.trim() })} /></label>)}
      {dirty && <button className="btn sm main" disabled={r.busy || !!bad || order}>Сохранить</button>}
      {bad && <p className="t-late" role="alert">{bad.title}: от {bad.min} до {bad.max}</p>}
      {order && <p className="t-late" role="alert">Руководителю сообщаем позже, чем предлагаем остальным</p>}
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
    </form>
  );
}
