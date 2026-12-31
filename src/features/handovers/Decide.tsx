import { useState } from 'react';
import { handovers, type Handover } from '../../api/handovers';
import { useLoad } from '../../app/useLoad';
import { useRun } from '../tasks/actions/useRun';

interface Props { h: Handover; onDone: (text: string) => void; onStale: () => void }
type Step = '' | 'accept' | 'decline' | 'settle';

function Reason({ label, hint, value, set }: { label: string; hint: string; value: string; set: (x: string) => void }) {
  return <textarea rows={2} maxLength={500} aria-label={label} placeholder={hint} value={value} onChange={(e) => set(e.target.value)} />;
}

// Диспетчер выбирает, кто делает: прежняя служба, та, которую просили, или любая другая. Подтверждать решение не нужно.
function Settle({ h, onDone, onStale, onBack }: Props & { onBack: () => void }) {
  const all = useLoad(handovers.services);
  const [svc, setSvc] = useState('');
  const [reason, setReason] = useState('');
  const r = useRun(onStale);
  const names = new Map([[h.fromServiceId, h.fromServiceName], [h.toServiceId, h.toServiceName], ...(all.data ?? []).map((s) => [s.id, s.title] as const)]);
  return (
    <div className="decide">
      <label>Кто делает
        <select value={svc} onChange={(e) => setSvc(e.target.value)}>
          <option value="">Выберите службу</option>
          {[...names].map(([id, title]) => <option key={id} value={id}>{title}{id === h.fromServiceId ? ' (сейчас у неё)' : ''}</option>)}
        </select>
      </label>
      <Reason label="Почему такое решение" hint="Почему, например: стояк в подвале обслуживает ЖЭУ" value={reason} set={setReason} />
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      <span className="row2">
        <button className="btn sm main" disabled={!svc || !reason.trim() || r.busy}
          onClick={() => void r.run((k) => handovers.settle(h.id, k, svc, reason.trim()), () => onDone(`Решено: ${names.get(svc) ?? ''}`))}>{!svc ? 'Выберите службу' : reason.trim() ? 'Сохранить решение' : 'Напишите, почему'}</button>
        <button className="btn sm" onClick={onBack}>Назад</button>
      </span>
    </div>
  );
}

/** Кнопки передачи. Что можно вошедшему, говорит ядро: canAnswer, canWithdraw, canSettle. */
export function Decide({ h, onDone, onStale }: Props) {
  const [step, setStep] = useState<Step>('');
  const [reason, setReason] = useState('');
  const r = useRun(onStale);
  const back = () => setStep('');
  if (step === 'settle') return <Settle h={h} onDone={onDone} onStale={onStale} onBack={back} />;
  if (step === 'decline') {
    return (
      <div className="decide">
        <Reason label="Почему отказываетесь" hint="Почему это не ваша работа" value={reason} set={setReason} />
        <p className="dim small">Дальше решит диспетчер. Он увидит вашу причину.</p>
        {r.error && <p className="t-late" role="alert">{r.error}</p>}
        <span className="row2">
          <button className="btn sm main" disabled={!reason.trim() || r.busy} onClick={() => void r.run((k) => handovers.decline(h.id, k, reason.trim()), () => onDone('Вы отказались, решит диспетчер'))}>Отказаться</button>
          <button className="btn sm" onClick={back}>Назад</button>
        </span>
      </div>
    );
  }
  if (!h.canAnswer && !h.canWithdraw && !h.canSettle) return null;
  return (
    <div className="decide">
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      <span className="row2">
        {h.canAnswer && <button className="btn sm main" disabled={r.busy} onClick={() => void r.run((k) => handovers.accept(h.id, k), () => onDone(`Заявка №${h.task.number} теперь в вашей службе`))}>Взять в службу</button>}
        {h.canAnswer && <button className="btn sm" onClick={() => setStep('decline')}>Отказаться…</button>}
        {h.canSettle && <button className={`btn sm ${h.state === 'dispute' ? 'main' : ''}`} onClick={() => setStep('settle')}>Решить…</button>}
        {h.canWithdraw && <button className="btn sm" disabled={r.busy} onClick={() => void r.run((k) => handovers.withdraw(h.id, k), () => onDone('Просьба отозвана'))}>Отозвать просьбу</button>}
      </span>
    </div>
  );
}
