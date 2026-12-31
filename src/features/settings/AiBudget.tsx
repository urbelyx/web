import { useState } from 'react';
import { stek, type AiBudgetChange, type AiStatus } from '../../api/stek';
import { useRun } from '../tasks/actions/useRun';
import { when } from '../tasks/format';
import { lasts, tokens } from './aiTrouble';

type Spend = AiStatus['spend'];
type Key = 'dailyTokens' | 'balanceTokens' | 'warnPercent' | 'tokenRate';
const FIELDS: { key: Key; title: string; min: number; max: number; whole: boolean }[] = [
  { key: 'balanceTokens', title: 'Остаток по ключу, токенов', min: 0, max: 2_000_000_000, whole: true },
  { key: 'dailyTokens', title: 'Не больше токенов в сутки', min: 1000, max: 1_000_000_000, whole: true },
  { key: 'warnPercent', title: 'Предупредить, когда останется, %', min: 1, max: 90, whole: true },
  { key: 'tokenRate', title: 'Токенов ключа за токен модели', min: 0.001, max: 100, whole: false },
];
const plain = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 3 });
/** «200 000» и «0,3» — так числа пишут люди и так их показывает кабинет. */
const read = (v: string) => Number(v.replace(/\s/g, '').replace(',', '.'));

function left(s: Spend, now: number): string {
  if (s.leftTokens == null) return 'Остаток неизвестен: сервис его не сообщил и он не вписан. Заранее программа не предупредит. Число — в кабинете ИИ-сервиса.';
  const said = s.serviceAt == null ? '' : ` Сервис сообщил ${when(s.serviceAt, now)}: ${tokens(s.serviceTokens ?? 0)}.`;
  const written = s.balanceAt == null ? ' Если у ключа в кабинете свой лимит, впишите его остаток: он может кончиться раньше.'
    : ` По ключу считаем от ${tokens(s.balanceTokens ?? 0)}, вписано ${when(s.balanceAt, now)}. Пополнили — впишите новый остаток.`;
  return `Осталось около ${tokens(s.leftTokens)}${lasts(s.daysLeft)}.${said}${written}`;
}

/** Расход ИИ: сколько потрачено, сколько осталось и пределы. Остаток счёта сообщает сервис, остаток ключа вписывают из кабинета. */
export function AiBudget({ s, now, onSaved }: { s: Spend; now: number; onSaved: () => void }) {
  // Поле остатка пустое: старое число, сохранённое ещё раз, начало бы отсчёт заново.
  const [v, setV] = useState<Record<Key, string>>({ balanceTokens: '', dailyTokens: plain(s.dailyTokens), warnPercent: plain(s.warnPercent), tokenRate: plain(s.tokenRate) });
  const r = useRun();
  const changed = FIELDS.filter((f) => (f.key === 'balanceTokens' ? v[f.key].trim() !== '' : read(v[f.key]) !== s[f.key]));
  const bad = changed.find((f) => { const n = read(v[f.key]); return v[f.key].trim() === '' || !(n >= f.min && n <= f.max) || (f.whole && !Number.isInteger(n)); });
  const save = (body: AiBudgetChange) => r.run(() => stek.setAiBudget(body), onSaved);
  return (
    <div className="flag">
      <div><b>Расход ИИ</b>
        <p className="dim small">Сегодня потрачено {tokens(s.todayTokens)} из {tokens(s.dailyTokens)} токенов. На половине предела останавливаются подсказки в заявках. Дойдёт до предела — до полуночи бот отвечает по своим правилам.</p>
        <p className="dim small">{left(s, now)}</p></div>
      <form className="form inline limits" aria-label="Расход ИИ" onSubmit={(e) => { e.preventDefault(); void save(Object.fromEntries(changed.map((f) => [f.key, read(v[f.key])]))); }}>
        {FIELDS.map((f) => <label key={f.key}>{f.title}<input className={f.max > 100 ? 'n big' : 'n'} inputMode={f.whole ? 'numeric' : 'decimal'} value={v[f.key]} onChange={(e) => setV({ ...v, [f.key]: e.target.value })} /></label>)}
        {changed.length > 0 && <button className="btn sm main" disabled={r.busy || !!bad}>Сохранить</button>}
        {s.balanceAt != null && <button type="button" className="btn sm" disabled={r.busy} onClick={() => void save({ balanceTokens: null })}>Убрать остаток</button>}
        {bad && <p className="t-late" role="alert">{bad.title}: от {plain(bad.min)} до {tokens(bad.max)}</p>}
        {r.error && <p className="t-late" role="alert">{r.error}</p>}
      </form>
    </div>
  );
}
