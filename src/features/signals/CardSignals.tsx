import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { signals, type Signal } from '../../api/signals';
import type { Task } from '../../api/types';
import type { Can } from '../../app/rights';
import { useLoad } from '../../app/useLoad';
import { useRun } from '../tasks/actions/useRun';
import { when } from '../tasks/format';
import { isEmergency, isOpen, needsPerson } from '../tasks/model';
import { Buttons } from './Buttons';
import { Dangers } from './Dangers';
import { buttonsOf, dangerText, kindClass, kindText } from './texts';
import { Recipients, State, Warnings } from './Who';
import { Works } from './Works';

// Кто разбирает заявку с неизвестной темой. Без сигнала (например, заявку создали вручную) взять можно здесь же.
function Triage({ t, can, free, now, onDone }: { t: Task; can: Can; free: boolean; now: number; onDone: () => void }) {
  const r = useRun(onDone);
  if (!can.task('tasks.assign', t) || (!t.triage && !(free && needsPerson(t)))) return null;
  const mine = can.self(t.triage?.by.id);
  const take = () => void r.run((k) => signals.triage(t.id, k, !!t.triage), onDone);
  return (
    <div className="sigbtn">
      {t.triage && <span>{mine ? 'Вы разбираете' : `Разбирает ${t.triage.by.name}`} с {when(t.triage.at, now)}</span>}
      {mine ? <button className="btn sm" disabled={r.busy} onClick={() => void r.run((k) => signals.triageBack(t.id, k), onDone)}>Вернуть с разбора</button>
        : <button className="btn sm" disabled={r.busy} onClick={take}>{t.triage ? 'Забрать себе' : 'Взять на разбор'}</button>}
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
    </div>
  );
}

/** Опасность названа, а сигнала нет: он ещё не поднялся или заявка из загруженной истории. */
function Named({ taskId }: { taskId: string }) {
  const { data } = useLoad(() => signals.dangersOf(taskId));
  const active = (data ?? []).filter((d) => d.state === 'active');
  return <p className="t-late">{active.length ? `Признак опасности: ${active.map(dangerText).join(', ')}` : 'В обращении назвали опасность'}</p>;
}

/** Сигнал аварии ядро числит за одной заявкой. Остальные заявки той же аварии находят его по общей группе: иначе из них не видно, кто её ведёт. */
async function ofTask(t: Task): Promise<{ own: Signal[]; shared?: Signal }> {
  // Сразу после объединения прежний сигнал ещё несколько секунд открыт, но опасностей в нём уже нет: их ведёт другая авария.
  const empty = (s: Signal) => s.kind === 'emergency' && !s.dangers?.length && !!t.emergencyGroup && s.subjectId !== t.emergencyGroup;
  const own = (await signals.list({ scope: 'all', taskId: t.id })).filter((s) => !empty(s));
  if (!t.emergencyGroup || !isOpen(t) || own.some((s) => s.kind === 'emergency')) return { own };
  return { own, shared: (await signals.list({ scope: 'all' })).find((s) => s.kind === 'emergency' && s.subjectId === t.emergencyGroup) };
}

/** Что в блоке сигналов сейчас: идёт ли авария и какие кнопки стоят. Карточка узнаёт об этом раньше, чем обновится сама заявка. */
export interface Shown { alarm: boolean; look: string }
export const NOTHING: Shown = { alarm: false, look: '' };

/** Сигналы в карточке заявки: кто принял, кому ушло, что нажать. */
export function CardSignals({ t, can, at, onDone, onShown }: { t: Task; can: Can; at: number | null; onDone: () => void; onShown: (now: Shown) => void }) {
  const [full, setFull] = useState('');
  const data = useLoad(() => ofTask(t), 15_000, isOpen(t));
  // Заявка перешла в другую аварию (объединили, разделили) — прежний сигнал уже не о ней, ждать следующего обновления нельзя.
  const group = useRef(t.emergencyGroup);
  const { reload } = data;
  useEffect(() => {
    if (group.current === t.emergencyGroup) return;
    group.current = t.emergencyGroup;
    void reload();
  }, [t.emergencyGroup, reload]);
  // Заявку закрыли: сигналы больше не запрашиваем, поэтому и прежний ответ не показываем — «Ждёт приёмки» остался бы на экране навсегда.
  const live = isOpen(t) ? data.data : null;
  const list = live?.own ?? [];
  const shared = live?.shared;
  const done = () => { void data.reload(); onDone(); };
  const alarm = [...list, ...(shared ? [shared] : [])].some((s) => s.kind === 'emergency' && s.state !== 'ended');
  const look = live ? list.map(buttonsOf).concat(shared?.id ?? '').join('|') : '';
  useLayoutEffect(() => onShown({ alarm, look }), [onShown, alarm, look]);
  const now = data.at ?? at ?? 0;
  const free = data.data !== null && !list.some((s) => s.kind === 'unclassified');
  return (
    <div className="cardsig">
      {t.hazard && isEmergency(t) && !list.some((s) => s.dangers?.length) && !shared?.dangers?.length && <Named taskId={t.id} />}
      {list.map((s) => (
        <section key={s.id} aria-label={`Сигнал: ${kindText(s)}`}>
          <span className={`badge ${kindClass(s.kind)}`}>{kindText(s)}</span>
          <div className="st"><State s={s} now={now} /><Warnings s={s} /></div>
          <Works s={s} now={now} />
          <button className="lnk who" aria-expanded={full === s.id} onClick={() => setFull(full === s.id ? '' : s.id)}>{full === s.id ? 'Скрыть' : `Кому сообщили: ${s.recipients.length}`}</button>
          {full === s.id && <Recipients s={s} now={now} />}
          <Buttons s={s} onDone={done} onStale={done} />
        </section>))}
      {shared && <section aria-label="Общая авария"><div className="st"><small>Авария общая с заявкой №{shared.taskNumber}</small><State s={shared} now={now} /><Warnings s={shared} /></div><Works s={shared} now={now} /></section>}
      <Dangers s={list.find((s) => s.kind === 'emergency' && s.state !== 'ended') ?? shared} t={t} now={now} onReload={done} />
      <Triage t={t} can={can} free={free} now={now} onDone={done} />
    </div>
  );
}
