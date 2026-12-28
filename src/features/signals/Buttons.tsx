import { useState } from 'react';
import { signals, type Signal, type Verdict } from '../../api/signals';
import { useRun } from '../tasks/actions/useRun';
import { aboutAcceptance, dangerText } from './texts';

const END = {
  dismiss: { ask: 'Снять пометку аварии? Заявка останется и пойдёт обычным порядком.', many: 'Что из этого не авария?', why: 'Как убедились, что опасности не было', yes: 'Да, снять', done: 'Пометка аварии снята' },
  resolve: { ask: 'Опасности больше нет? Сигнал закончится, после этого работу можно принять. Ремонт может продолжаться.', many: 'Что уже устранено? Об остальном сигнал продолжится.', why: 'Кто и как проверил. Без телефонов и имён жителей', yes: 'Да, устранена', done: 'Авария устранена' },
};

const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/** Вопрос перед концом аварии. Опасностей несколько — человек отмечает, какие закончились; сам за него никто не выбирает. Основание остаётся в истории. */
function Question({ s, how, busy, onYes, onNo }: { s: Signal; how: keyof typeof END; busy: boolean; onYes: (v: Verdict) => void; onNo: () => void }) {
  const all = s.dangers ?? [];
  const [on, setOn] = useState<string[]>([]);
  const [basis, setBasis] = useState('');
  const many = all.length > 1;
  const dangers = many ? on : all.map((d) => d.id);
  return <>
    <span>{many ? END[how].many : END[how].ask}</span>
    {many && all.map((d) => <label key={d.id} className="danger"><input type="checkbox" checked={on.includes(d.id)} onChange={() => setOn(flip(on, d.id))} /> {dangerText(d)}</label>)}
    <textarea rows={2} maxLength={1000} aria-label="Основание" placeholder={END[how].why} value={basis} onChange={(e) => setBasis(e.target.value)} />
    <button className="btn sm warn" disabled={busy || !basis.trim() || (many && !on.length)} onClick={() => onYes({ dangers, basis: basis.trim() })}>{many ? 'Готово' : END[how].yes}</button>
    <button className="btn sm" onClick={onNo}>Нет</button>
  </>;
}

/** Кнопки сигнала. Что показать, решает ядро: canAccept, canRelease, canConfirm. */
export function Buttons({ s, onDone, onStale }: { s: Signal; onDone: (text: string) => void; onStale: () => void }) {
  const [asked, setAsked] = useState<{ how: keyof typeof END; dangersVersion: Signal['dangersVersion'] } | null>(null);
  // Пока человек думал над вопросом, состав опасностей изменился (назвали, объединили, разделили) — вопрос снимается: ответ относился к прежнему.
  const ending = asked && asked.dangersVersion === s.dangersVersion ? asked.how : null;
  const ask = (how: keyof typeof END) => setAsked({ how, dangersVersion: s.dangersVersion });
  const r = useRun(onStale);
  const act = (fn: (id: string, key: string) => Promise<void>, text: string) => void r.run((k) => fn(s.id, k), () => onDone(text));
  const finish = (how: keyof typeof END, v: Verdict) => void r.run((k) => signals[how](s, v, k), () => {
    setAsked(null);
    onDone(v.dangers.length < (s.dangers ?? []).length ? 'Отмечено. Об остальных опасностях сигнал продолжается' : END[how].done);
  });
  if (!s.canAccept && !s.canRelease && !s.canConfirm) return null;
  return (
    <div className="sigbtn">
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      {ending ? <Question key={`${ending}:${s.dangersVersion ?? ''}`} s={s} how={ending} busy={r.busy} onYes={(v) => finish(ending, v)} onNo={() => setAsked(null)} /> : <>
        {s.canAccept && <button className="btn sm main" disabled={r.busy} onClick={() => act(signals.accept, aboutAcceptance(s.kind) ? 'Отмечено: вы проверите' : 'Сигнал принят')}>{s.kind === 'unclassified' ? 'Взять на разбор' : aboutAcceptance(s.kind) ? 'Вижу, проверю' : 'Принять сигнал'}</button>}
        {s.canRelease && <button className="btn sm" disabled={r.busy} onClick={() => act(signals.release, 'Сигнал передан дальше')}>Передать дальше</button>}
        {s.canConfirm && !s.confirmed && <button className="btn sm" disabled={r.busy} onClick={() => act(signals.confirm, 'Авария подтверждена')}>Подтвердить аварию</button>}
        {s.canConfirm && <button className="btn sm" disabled={r.busy} onClick={() => ask('resolve')}>Авария устранена</button>}
        {s.canConfirm && <button className="btn sm" disabled={r.busy} onClick={() => ask('dismiss')}>Не авария</button>}
      </>}
    </div>
  );
}
