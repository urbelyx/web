import { useState } from 'react';
import { errorText } from '../../api/errors';
import { signals, type Signal } from '../../api/signals';
import type { Can } from '../../app/rights';
import { useLoad } from '../../app/useLoad';
import { Toast, useToast } from '../../ui/Toast';
import { useSettled } from '../../ui/useSettled';
import { plural, since } from '../tasks/format';
import { Buttons } from './Buttons';
import { Digest } from './Digest';
import { buttonsOf, kindClass, kindText, sortSignals } from './texts';
import { Recipients, State, Warnings } from './Who';
import { Works } from './Works';

type Tab = 'mine' | 'all' | 'ended' | 'digest';
const TITLE: Record<Tab, string> = { mine: 'Мне', all: 'Все открытые', ended: 'Завершённые', digest: 'Сводка' };
const EMPTY: Record<'mine' | 'all' | 'ended', [string, string]> = {
  mine: ['Сигналов для вас нет', 'Авария, просрочка или неизвестная тема появятся здесь и подадут звук.'],
  all: ['Открытых сигналов нет', 'Всё, о чём сообщала программа, решено.'],
  ended: ['Завершённых сигналов нет', 'Сигнал завершается сам, когда причина исчезла.'],
};

function Row({ s, now, onOpen, onDone, onStale }: { s: Signal; now: number; onOpen: (id: string) => void; onDone: (t: string) => void; onStale: () => void }) {
  const [full, setFull] = useState(false);
  return (
    <tr className={`sig ${s.kind === 'emergency' && s.state !== 'ended' ? 'emg' : ''}`}>
      <td style={{ width: 190 }}><span className={`badge ${kindClass(s.kind)}`}>{kindText(s)}</span><small>{since(s.openedAt, now)}</small></td>
      <td>
        {s.taskId && s.addressText ? <button className="lnk open" onClick={() => onOpen(s.taskId!)}>{s.addressText}</button> : <b>{s.title}</b>}
        <small>{[s.taskNumber ? `№${s.taskNumber}` : '', s.addressText ? s.title : '', s.serviceName, s.reports > 1 ? `${s.reports} ${plural(s.reports, 'обращение', 'обращения', 'обращений')}` : ''].filter(Boolean).join(' · ')}</small>
        <Warnings s={s} />
        <Works s={s} now={now} />
      </td>
      <td style={{ width: 260 }}>
        <State s={s} now={now} />
        <button className="lnk who" aria-expanded={full} onClick={() => setFull(!full)}>{full ? 'Скрыть' : `Кому сообщили: ${s.recipients.length}`}</button>
        {full && <Recipients s={s} now={now} />}
      </td>
      <td style={{ width: 300 }}>{s.kind === 'unparsed' && s.state !== 'ended' && <button className="lnk" onClick={() => onOpen('')}>Прочитать в «Заявках»</button>}<Buttons s={s} onDone={onDone} onStale={onStale} /></td>
    </tr>
  );
}

function List({ tab, onOpen, say }: { tab: 'mine' | 'all' | 'ended'; onOpen: (id: string) => void; say: (t: string) => void }) {
  const data = useLoad(() => signals.list(tab === 'ended' ? { scope: 'all', state: 'ended' } : { scope: tab }), 10_000);
  const list = data.data ? (tab === 'ended' ? data.data : sortSignals(data.data)) : null;
  const now = data.at ?? 0;
  const moving = useSettled(list ? tab : '', (list ?? []).map(buttonsOf).join('|'));
  if (data.error != null && !list) return <div className="err" role="alert"><span>{errorText(data.error)}</span><button className="btn sm" onClick={() => void data.reload()}>Повторить</button></div>;
  if (!list) return <div className="empty">Загрузка…</div>;
  return <>
    {data.error != null && <div className="err" role="status"><span>Нет связи с сервером. Список мог измениться.</span></div>}
    {!list.length && <div className="empty"><b>{EMPTY[tab][0]}</b>{EMPTY[tab][1]}</div>}
    {list.length > 0 && <table aria-label={TITLE[tab]} className={moving ? 'moving' : undefined}><tbody>{list.map((s) => <Row key={s.id} s={s} now={now} onOpen={onOpen} onDone={(t) => { say(t); void data.reload(); }} onStale={() => void data.reload()} />)}</tbody></table>}
  </>;
}

/** «Сигналы»: что требует ответа человека, кто принял и кому ушло. Правила и сроки — в ядре. */
export function SignalsScreen({ can, onOpen }: { can: Can; onOpen: (taskId: string) => void }) {
  const [tab, setTab] = useState<Tab>('mine');
  const toast = useToast();
  const tabs: Tab[] = ['mine', ...(can('tasks.view') ? ['all', 'ended'] as const : []), ...(can.org('tasks.view') ? ['digest'] as const : [])];
  return (
    <div className="body">
      <div className="content">
        <div className="mainc wide">
          <div className="box">
            <h1 className="h">Сигналы</h1>
            <div className="tabs" role="tablist">{tabs.map((k) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{TITLE[k]}</button>)}</div>
            {tab === 'digest' ? <Digest onOpen={onOpen} /> : <List key={tab} tab={tab} onOpen={onOpen} say={toast.say} />}
          </div>
        </div>
      </div>
      <Toast t={toast} onOpen={() => undefined} />
    </div>
  );
}
