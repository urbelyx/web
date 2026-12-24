import { useState } from 'react';
import type { SignalRule, SignalRules, SignalStep } from '../../api/signals';
import { stek } from '../../api/stek';
import { useRun } from '../tasks/actions/useRun';
import { TARGET } from '../signals/texts';
import { badRules, minutesText, RULES, stepText, TARGETS, type RuleKey } from './ruleTexts';

function Step({ s, first, urgent, personal, onChange, onDrop }: { s: SignalStep; first: boolean; urgent: boolean; personal: boolean; onChange: (s: SignalStep) => void; onDrop: () => void }) {
  const flip = (k: SignalStep['to'][number]) => onChange({ ...s, to: s.to.includes(k) ? s.to.filter((x) => x !== k) : [...s.to, k] });
  return (
    <div className="step">
      <span className="row2">{first ? <b>Сразу</b> : <>Если не приняли, через <input className="n" inputMode="numeric" aria-label="Минут до ступени" value={s.afterMinutes || ''} onChange={(e) => onChange({ ...s, afterMinutes: Number(e.target.value.replace(/\D/g, '')) })} /> мин <button className="lnk" onClick={onDrop}>Убрать ступень</button></>}</span>
      <div className="chips">{TARGETS.filter((k) => personal || k !== 'person').map((k) => <button key={k} aria-pressed={s.to.includes(k)} className={s.to.includes(k) ? 'on' : ''} onClick={() => flip(k)}>{TARGET[k]}</button>)}</div>
      {!urgent && <label className="chk"><input type="checkbox" checked={s.anyTime} onChange={(e) => onChange({ ...s, anyTime: e.target.checked })} /> присылать и в нерабочее время</label>}
    </div>
  );
}

function Rule({ k, title, value, onChange }: { k: RuleKey; title: string; value: SignalRule; onChange: (r: SignalRule) => void }) {
  const urgent = k === 'emergency';
  const step = (i: number, s: SignalStep) => onChange({ ...value, steps: value.steps.map((x, j) => (j === i ? s : x)) });
  const num = (f: 'repeatMinutes' | 'controlMinutes', text: string) => (
    <label className="row2">{text} <input className="n" inputMode="numeric" value={value[f] || ''} onChange={(e) => onChange({ ...value, [f]: Number(e.target.value.replace(/\D/g, '')) })} /> мин</label>);
  return (
    <details className="rule">
      <summary>{title}<small>{value.steps.map(stepText).join('; ')}. Повтор каждые {minutesText(value.repeatMinutes)}.</small></summary>
      {value.steps.map((s, i) => <Step key={i} s={s} first={i === 0} urgent={urgent} personal={k === 'reportConfirm' || k === 'outageCheck'} onChange={(x) => step(i, x)} onDrop={() => onChange({ ...value, steps: value.steps.filter((_, j) => j !== i) })} />)}
      {value.steps.length < 6 && <button className="lnk" onClick={() => onChange({ ...value, steps: [...value.steps, { afterMinutes: 60, to: [], anyTime: urgent }] })}>Добавить ступень</button>}
      {num('repeatMinutes', 'Повторять всем каждые')}
      {num('controlMinutes', 'После принятия проверить через')}
    </details>
  );
}

/** Порядок и сроки сигналов сотрудникам. Ядро принимает набор целиком. */
export function SignalRulesForm({ value, onSaved }: { value: SignalRules; onSaved: (t: string) => void }) {
  const [v, setV] = useState(value);
  const r = useRun();
  const changed = JSON.stringify(v) !== JSON.stringify(value);
  const bad = badRules(v);
  const hours = (f: 'reviewDigestHours' | 'reviewEmergencyDigestHours', text: string) => (
    <label>{text}<input className="n" inputMode="numeric" value={v[f] || ''} onChange={(e) => setV({ ...v, [f]: Number(e.target.value.replace(/\D/g, '')) })} /></label>);
  return (
    <section className="box pad" aria-label="Порядок сигналов">
      <h2>Порядок сигналов</h2>
      <p className="dim small">Кому сообщать, через сколько и когда повторять, если никто не принял. Вне рабочих часов обычные сигналы получают только те, кто на смене, остальные утром. Аварийные приходят всегда.</p>
      {RULES.map(([k, title]) => { const rule = v[k]; return rule && <Rule key={k} k={k} title={title} value={rule} onChange={(x) => setV({ ...v, [k]: x })} />; })}
      <div className="form inline limits">
        <label>Сводка директору в<input type="time" value={v.digestAt} onChange={(e) => setV({ ...v, digestAt: e.target.value })} /></label>
        {hours('reviewDigestHours', 'Приёмка в сводку, часов')}
        {hours('reviewEmergencyDigestHours', 'Приёмка аварийных, часов')}
      </div>
      {changed && bad && <p className="t-late" role="alert">{bad}</p>}
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      {changed && <span className="row2"><button className="btn sm main" disabled={r.busy || !!bad} onClick={() => void r.run(() => stek.setSettings({ signalRules: v }), () => onSaved('Порядок сигналов сохранён'))}>Сохранить</button><button className="btn sm" onClick={() => setV(value)}>Отмена</button></span>}
    </section>
  );
}
