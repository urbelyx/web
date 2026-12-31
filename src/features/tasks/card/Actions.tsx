import { useState } from 'react';
import type { Task } from '../../../api/types';
import type { Can } from '../../../app/rights';
import { Assign } from '../actions/Assign';
import { Cancel } from '../actions/Cancel';
import { Classify } from '../actions/Classify';
import { PartnerWork } from '../actions/PartnerWork';
import { Referral } from '../actions/Referral';
import { Resolve } from '../actions/Resolve';
import { Return } from '../actions/Return';
import { canWork, Complete, OwnWork } from '../actions/OwnWork';
import { OutageCheck } from '../actions/OutageCheck';
import { actions } from '../actions/run';
import { Split } from '../actions/Split';
import { AskTransfer } from '../actions/AskTransfer';
import { canAsk, Transfer, transferTargets } from '../actions/Transfer';
import { Wait, WaitButtons } from '../actions/Wait';
import { useRun } from '../actions/useRun';
import { isEmergency, isOpen } from '../model';
import type { TasksState } from '../useTasks';

type Mode = '' | 'assign' | 'cancel' | 'resolve' | 'referral' | 'transfer' | 'ask' | 'return' | 'complete' | 'wait' | 'split';
interface Props { t: Task; st: TasksState; can: Can; alarm: boolean; onDone: (text: string) => void; onStay: (text: string) => void; onAsked: (text: string) => void }

// Выполнена — подтвердить или вернуть. Права и состояние проверяет ядро; здесь только не показываем лишнего.
function Done({ t, st, can, alarm, onDone, onReturn }: { t: Task; st: TasksState; can: Can; alarm: boolean; onDone: (text: string) => void; onReturn: () => void }) {
  const r = useRun(() => void st.tasks.reload());
  // Свою работу человек не принимает (владелец, 23.12).
  if (can.self(t.assigneeId)) return <div className="foot"><div className="note" role="status">Это ваша работа. Принять её должен другой сотрудник.</div></div>;
  return (
    <div className="foot">
      {r.error && <div className="note" role="alert">{r.error}</div>}
      {/* При аварии ядро работу не примет: об этом сказано на самой кнопке. */}
      <button className="btn main" disabled={r.busy || alarm} onClick={() => void r.run((k) => actions.confirm(t, k), () => onDone('Подтверждено, заявка закрыта'))}>{alarm ? 'Сначала авария: сигнал выше' : 'Подтвердить'}</button>
      <div className="sec"><button className="btn sm" onClick={onReturn}>Вернуть на доработку</button></div>
    </div>
  );
}

// Вторые кнопки: другая служба, без выезда, отменить.
function Secondary({ t, st, can, set }: { t: Task; st: TasksState; can: Can; set: (m: Mode) => void }) {
  const transfer = t.status !== 'done' && !t.handover && transferTargets(t, st, can).length > 0;
  const ask = canAsk(t, can);
  const may = can.task('tasks.resolve', t);
  const resolve = may && (t.status === 'new' || t.status === 'assigned');
  const other = may && t.status !== 'done' && !t.partnerWork && can('services.view') && !t.quiet && !isEmergency(t);
  const cancel = can.task('tasks.cancel', t);
  // Делит обращение только диспетчер (решение владельца, 25.12).
  const split = can.org('tasks.handover') && can.org('tasks.create') && t.status !== 'done' && !t.quiet && !t.fieldWork;
  if (!transfer && !ask && !resolve && !other && !split && !cancel) return null;
  return (
    <div className="sec">
      {transfer && <button className="btn sm" onClick={() => set('transfer')}>Другая служба</button>}
      {ask && <button className="btn sm" onClick={() => set('ask')}>Другая служба</button>}
      {resolve && <button className="btn sm" onClick={() => set('resolve')}>Без выезда</button>}
      {other && <button className="btn sm" onClick={() => set('referral')}>Другая организация</button>}
      {split && <button className="btn sm" onClick={() => set('split')}>Разделить</button>}
      {cancel && <button className="btn sm warn" onClick={() => set('cancel')}>Отменить</button>}
    </div>
  );
}

export function Actions({ t, st, can, alarm, onDone, onStay, onAsked }: Props) {
  const [mode, setMode] = useState<Mode>('');
  const back = () => setMode('');
  // Ждёт проверки или уже закрыта как отключение: сначала решение диспетчера, исполнителя пока не назначают.
  const linked = t.outage?.link === 'linked' && t.status === 'closed' && can.task('tasks.assign', t);
  if (linked || (t.outage?.link === 'check' && t.status === 'new' && mode !== 'cancel')) {
    return <div className="foot"><OutageCheck t={t} st={st} can={can} onDone={onDone} />{!linked && can.task('tasks.cancel', t) && <div className="sec"><button className="btn sm warn" onClick={() => setMode('cancel')}>Отменить</button></div>}</div>;
  }
  if (!isOpen(t)) return null;
  const form = { t, st, can, onDone, onBack: back };
  if (mode === 'assign') return <div className="foot"><Assign {...form} /></div>;
  if (mode === 'cancel') return <div className="foot"><Cancel {...form} /></div>;
  if (mode === 'resolve') return <div className="foot"><Resolve {...form} /></div>;
  if (mode === 'referral') return <div className="foot"><Referral t={t} st={st} onDone={onDone} onBack={back} /></div>;
  if (mode === 'transfer') return <div className="foot"><Transfer {...form} /></div>;
  if (mode === 'ask') return <div className="foot"><AskTransfer {...form} onDone={onAsked} /></div>;
  if (mode === 'return') return <div className="foot"><Return {...form} /></div>;
  if (mode === 'wait') return <div className="foot"><Wait {...form} /></div>;
  if (mode === 'split') return <div className="foot"><Split t={t} st={st} onDone={onDone} onBack={back} /></div>;
  const own = canWork(t, can);
  if (mode === 'complete' && own) return <div className="foot"><Complete t={t} st={st} onDone={onDone} onBack={back} /></div>;
  if (t.status === 'done') return can.task('tasks.confirm', t) ? <Done t={t} st={st} can={can} alarm={alarm} onDone={onDone} onReturn={() => setMode('return')} /> : null;
  const canAssign = can.task('tasks.assign', t);
  if (!t.workTypeId && canAssign) return <div className="foot"><Classify t={t} st={st} can={can} onDone={onDone} /><Secondary t={t} st={st} can={can} set={setMode} /></div>;
  // У начатой работы это не главный шаг: ход уже есть, исполнителя меняют, только если он не справится.
  const main = !own && t.status !== 'in_progress';
  return (
    <div className="foot">
      {t.partnerWork && can.task('tasks.resolve', t) && <PartnerWork t={t} st={st} onDone={onStay} />}
      {own && <OwnWork t={t} st={st} onDone={onStay} onComplete={() => setMode('complete')} />}
      {canAssign && <button className={main ? 'btn main' : 'btn'} onClick={() => setMode('assign')}>{t.assigneeId ? 'Отдать другому' : 'Отдать исполнителю'}</button>}
      <WaitButtons t={t} st={st} can={can} onDone={onDone} onOpen={() => setMode('wait')} />
      <Secondary t={t} st={st} can={can} set={setMode} />
    </div>
  );
}
