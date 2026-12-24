import { useState } from 'react';
import { signals, type DangerKind, type Signal } from '../../api/signals';
import { useRun } from '../tasks/actions/useRun';
import { dangerText } from './texts';

const END = {
  dismiss: { ask: 'Снять пометку аварии? Заявка останется и пойдёт обычным порядком.', many: 'Что из этого не авария?', yes: 'Да, снять', done: 'Пометка аварии снята' },
  resolve: { ask: 'Опасности больше нет? Сигнал закончится, после этого работу можно принять. Ремонт может продолжаться.', many: 'Что уже устранено? Об остальном сигнал продолжится.', yes: 'Да, устранена', done: 'Авария устранена' },
};

/** Вопрос перед концом аварии. Опасностей несколько — человек отмечает, какие закончились; сам за него никто не выбирает. */
function Question({ s, how, busy, onYes, onNo }: { s: Signal; how: keyof typeof END; busy: boolean; onYes: (kinds: DangerKind[]) => void; onNo: () => void }) {
  const all = (s.dangers ?? []).map((d) => d.kind);
  const [on, setOn] = useState<DangerKind[]>([]);
  const many = all.length > 1;
  const kinds = many ? all.filter((k) => on.includes(k)) : all;
  const flip = (k: DangerKind) => setOn(on.includes(k) ? on.filter((x) => x !== k) : [...on, k]);
  return <>
    <span>{many ? END[how].many : END[how].ask}</span>
    {many && all.map((k) => <label key={k} className="danger"><input type="checkbox" checked={on.includes(k)} onChange={() => flip(k)} /> {dangerText(k)}</label>)}
    <button className="btn sm warn" disabled={busy || (many && !kinds.length)} onClick={() => onYes(kinds)}>{many ? 'Готово' : END[how].yes}</button>
    <button className="btn sm" onClick={onNo}>Нет</button>
  </>;
}

/** Кнопки сигнала. Что показать, решает ядро: canAccept, canRelease, canConfirm. */
export function Buttons({ s, onDone, onStale }: { s: Signal; onDone: (text: string) => void; onStale: () => void }) {
  const [asked, setAsked] = useState<{ how: keyof typeof END; dangerAt: Signal['dangerAt'] } | null>(null);
  // Пока человек думал над вопросом, назвали новую опасность — вопрос снимается: ответ относился к прежней.
  const ending = asked && asked.dangerAt === s.dangerAt ? asked.how : null;
  const ask = (how: keyof typeof END) => setAsked({ how, dangerAt: s.dangerAt });
  const r = useRun(onStale);
  const act = (fn: (id: string, key: string) => Promise<void>, text: string) => void r.run((k) => fn(s.id, k), () => onDone(text));
  const finish = (how: keyof typeof END, kinds: DangerKind[]) => void r.run((k) => signals[how](s, kinds, k), () => {
    setAsked(null);
    onDone(kinds.length < (s.dangers ?? []).length ? 'Отмечено. Об остальных опасностях сигнал продолжается' : END[how].done);
  });
  if (!s.canAccept && !s.canRelease && !s.canConfirm) return null;
  return (
    <div className="sigbtn">
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      {ending ? <Question key={`${ending}:${s.dangerAt ?? ''}`} s={s} how={ending} busy={r.busy} onYes={(kinds) => finish(ending, kinds)} onNo={() => setAsked(null)} /> : <>
        {s.canAccept && <button className="btn sm main" disabled={r.busy} onClick={() => act(signals.accept, 'Сигнал принят')}>{s.kind === 'unclassified' ? 'Взять на разбор' : 'Принять'}</button>}
        {s.canRelease && <button className="btn sm" disabled={r.busy} onClick={() => act(signals.release, 'Сигнал передан дальше')}>Передать дальше</button>}
        {s.canConfirm && !s.confirmed && <button className="btn sm" disabled={r.busy} onClick={() => act(signals.confirm, 'Авария подтверждена')}>Подтвердить аварию</button>}
        {s.canConfirm && <button className="btn sm" disabled={r.busy} onClick={() => ask('resolve')}>Авария устранена</button>}
        {s.canConfirm && <button className="btn sm" disabled={r.busy} onClick={() => ask('dismiss')}>Не авария</button>}
      </>}
    </div>
  );
}
