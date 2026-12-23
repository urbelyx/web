import { useState } from 'react';
import { signals, type Signal } from '../../api/signals';
import { useRun } from '../tasks/actions/useRun';

const END = {
  dismiss: { ask: 'Снять пометку аварии? Заявка останется и пойдёт обычным порядком.', yes: 'Да, снять', done: 'Пометка аварии снята' },
  resolve: { ask: 'Опасности больше нет? Сигнал закончится, после этого работу можно принять. Ремонт может продолжаться.', yes: 'Да, устранена', done: 'Авария устранена' },
};

/** Кнопки сигнала. Что показать, решает ядро: canAccept, canRelease, canConfirm. */
export function Buttons({ s, onDone, onStale }: { s: Signal; onDone: (text: string) => void; onStale: () => void }) {
  const [asked, setAsked] = useState<{ how: keyof typeof END; dangerAt: Signal['dangerAt'] } | null>(null);
  // Пока человек думал над вопросом, назвали новую опасность — вопрос снимается: ответ относился к прежней.
  const ending = asked && asked.dangerAt === s.dangerAt ? asked.how : null;
  const ask = (how: keyof typeof END) => setAsked({ how, dangerAt: s.dangerAt });
  const r = useRun(onStale);
  const act = (fn: (id: string, key: string) => Promise<void>, text: string) => void r.run((k) => fn(s.id, k), () => onDone(text));
  const finish = (how: keyof typeof END) => void r.run((k) => signals[how](s, k), () => { setAsked(null); onDone(END[how].done); });
  if (!s.canAccept && !s.canRelease && !s.canConfirm) return null;
  return (
    <div className="sigbtn">
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      {ending ? <>
        <span>{END[ending].ask}</span>
        <button className="btn sm warn" disabled={r.busy} onClick={() => finish(ending)}>{END[ending].yes}</button>
        <button className="btn sm" onClick={() => setAsked(null)}>Нет</button>
      </> : <>
        {s.canAccept && <button className="btn sm main" disabled={r.busy} onClick={() => act(signals.accept, 'Сигнал принят')}>{s.kind === 'unclassified' ? 'Взять на разбор' : 'Принять'}</button>}
        {s.canRelease && <button className="btn sm" disabled={r.busy} onClick={() => act(signals.release, 'Сигнал передан дальше')}>Передать дальше</button>}
        {s.canConfirm && !s.confirmed && <button className="btn sm" disabled={r.busy} onClick={() => act(signals.confirm, 'Авария подтверждена')}>Подтвердить аварию</button>}
        {s.canConfirm && <button className="btn sm" disabled={r.busy} onClick={() => ask('resolve')}>Авария устранена</button>}
        {s.canConfirm && <button className="btn sm" disabled={r.busy} onClick={() => ask('dismiss')}>Не авария</button>}
      </>}
    </div>
  );
}
