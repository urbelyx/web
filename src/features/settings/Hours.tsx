import { useState } from 'react';
import type { components } from '../../api/schema.d';
import { stek } from '../../api/stek';
import { useRun } from '../tasks/actions/useRun';

type Hours = components['schemas']['BotHours'];
type Day = keyof Hours['week'];
const DAYS: [Day, string][] = [['mon', 'Понедельник'], ['tue', 'Вторник'], ['wed', 'Среда'], ['thu', 'Четверг'], ['fri', 'Пятница'], ['sat', 'Суббота'], ['sun', 'Воскресенье']];
const human = (d: string) => d.split('-').reverse().join('.');

function Dates({ title, items, onChange }: { title: string; items: string[]; onChange: (x: string[]) => void }) {
  const [date, setDate] = useState('');
  const add = () => { onChange([...new Set([...items, date])].sort()); setDate(''); };
  return (
    <div className="dates"><b>{title}</b>
      <div className="chips">{items.map((d) => <button key={d} title="Убрать" onClick={() => onChange(items.filter((x) => x !== d))}>{human(d)} ×</button>)}</div>
      <span className="row2"><input type="date" aria-label={title} value={date} onChange={(e) => setDate(e.target.value)} /><button className="btn sm" disabled={!date} onClick={add}>Добавить</button></span>
    </div>
  );
}

/** Часы приёма заявок ботом. Вне часов бот предупреждает и не отправляет обычную заявку; опасность принимает всегда. */
export function BotHours({ value, onSaved }: { value: Hours; onSaved: (text: string) => void }) {
  const [h, setH] = useState(value);
  const r = useRun();
  const day = (d: Day, x: Partial<Hours['week'][Day]>) => setH({ ...h, week: { ...h.week, [d]: { ...h.week[d], ...x } } });
  const changed = JSON.stringify(h) !== JSON.stringify(value);
  const save = () => r.run(() => stek.setSettings({ botHours: h }), () => onSaved('Часы приёма сохранены'));
  return (
    <div className="flag hours">
      <div><b>Часы приёма заявок в боте</b>
        <p className="dim small">Вне часов бот скажет, когда откроется приём, и сохранит черновик жителя. Заявку об опасности примет в любое время.</p></div>
      <div className="chips" role="radiogroup" aria-label="Часы приёма">
        {([['always', 'Круглосуточно'], ['schedule', 'По графику']] as const).map(([mode, title]) => (
          <button key={mode} role="radio" aria-checked={h.mode === mode} className={h.mode === mode ? 'on' : ''} onClick={() => setH({ ...h, mode })}>{title}</button>))}
      </div>
      {h.mode === 'schedule' && <>
        <div className="hourdays">{DAYS.map(([d, title]) => (
          <div key={d}><label><input type="checkbox" checked={h.week[d].open} onChange={(e) => day(d, { open: e.target.checked })} /> {title}</label>
            {h.week[d].open ? <span><input type="time" aria-label={`${title}, с`} value={h.week[d].from} onChange={(e) => day(d, { from: e.target.value })} /> — <input type="time" aria-label={`${title}, до`} value={h.week[d].to} onChange={(e) => day(d, { to: e.target.value })} /></span> : <span className="dim">приёма нет</span>}
          </div>))}</div>
        <Dates title="Нерабочие даты" items={h.closedDates} onChange={(closedDates) => setH({ ...h, closedDates })} />
        <Dates title="Рабочие даты (вместо выходного)" items={h.openDates} onChange={(openDates) => setH({ ...h, openDates })} />
      </>}
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      {changed && <span className="row2"><button className="btn sm main" disabled={r.busy} onClick={() => void save()}>Сохранить</button><button className="btn sm" onClick={() => setH(value)}>Отмена</button></span>}
    </div>
  );
}
