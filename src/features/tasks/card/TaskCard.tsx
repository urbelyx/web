import { useState } from 'react';
import type { Task, TaskHistoryItem } from '../../../api/types';
import type { Can } from '../../../app/rights';
import { flat, when } from '../format';
import { isEmergency, isOpen, SOURCE, STATUS } from '../model';
import { waitLine } from '../wait';
import { StateBadge } from '../list/Row';
import type { TasksState } from '../useTasks';
import { Heard } from '../actions/useRun';
import { Actions } from './Actions';
import { Facts } from './Facts';
import { History } from './History';
import { Helper } from './Helper';
import { Notes } from './Notes';
import { Complexity, Offers } from './Offers';
import { OfferNote } from './OfferNote';
import { Reply } from './Reply';
import { Talk } from './Talk';
import { useFeatures } from '../../../app/features';
import { Told, useAlarm, useTold } from './Moment';
import { Standing } from './Standing';
import { Photos } from './Photos';
import { Edit } from './Edit';
import { PartnerEnded, Result } from './Result';
import { CardReports } from '../reports/Lists';
import { CardSignals } from '../../signals/CardSignals';
import { EndedLine } from '../../signals/EndedLine';
import { TaskHandover } from '../../handovers/TaskHandover';
import { Linked } from './Linked';
import { HouseNow } from '../../housenow/HouseNow';

interface Props { task: Task | null; st: TasksState; can: Can; open: boolean; onClose: () => void; onDone: (text: string) => void; onStay: (text: string) => void; onReload: () => void; reportTick: number; onReport: (id: string) => void; onOpen: (id: string) => void }

function Phone({ phone }: { phone: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => void navigator.clipboard?.writeText(phone).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  return <div className="ph"><a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a><button className="lnk" onClick={copy}>{copied ? 'Скопировано' : 'Скопировать'}</button></div>;
}

/** Состояние и слова обращения. */
function Words({ t }: { t: Task }) {
  const [full, setFull] = useState(false);
  const text = t.description || t.title;
  return <>
    <StateBadge t={t} />{isEmergency(t) && <> <span className={`badge ${STATUS[t.status][1]}`}>{STATUS[t.status][0]}</span></>}{t.wait && <> <span className="badge b-asg">{waitLine(t)}</span></>}{t.partnerWork && <> <span className="badge b-asg">у подрядчика</span></>}
    <div className={`q ${full ? 'full' : ''}`}>{text}</div>
    {text.length > 220 && !full && <button className="lnk more" onClick={() => setFull(true)}>Показать полностью</button>}
  </>;
}

// Заявку изменил кто-то другой, пока она была открыта: говорим об этом, а не меняем карточку молча.
function Changed({ t, seen, mine, onOk }: { t: Task; seen: number; mine: number | undefined; onOk: () => void }) {
  if (t.version === seen || t.version === mine) return null;
  return <div className="note" role="alert">Заявку только что изменил другой сотрудник, ниже — как она выглядит сейчас. Если вы что-то выбирали, выберите заново. <button className="lnk" onClick={onOk}>Понятно</button></div>;
}

/** Адрес, исправление обращения и телефон. */
function Head({ t, canFix, onStale, onFixed }: { t: Task; canFix: boolean; onStale: () => void; onFixed: () => void }) {
  const [editing, setEditing] = useState(false);
  const [fixed, setFixed] = useState('');
  const addr = [t.address.text, flat(t.address.premise), t.address.entrance ? `подъезд ${t.address.entrance}` : ''].filter(Boolean).join(', ');
  return <>
    {editing ? <Edit t={t} onBack={() => setEditing(false)} onStale={onStale} onDone={(x) => { setEditing(false); setFixed(x); onFixed(); }} />
      : <h2>{addr}{canFix && !['closed', 'cancelled', 'done'].includes(t.status) && <button className="lnk fix" onClick={() => { setFixed(''); setEditing(true); }}>Исправить</button>}</h2>}
    {fixed && !editing && <div className="ok" role="status">{fixed}</div>}
    {t.applicantPhone && <Phone phone={t.applicantPhone} />}
  </>;
}

export function TaskCard({ task: t, st, can, open, onClose, onDone, onStay, onReload, reportTick, onReport, onOpen }: Props) {
  const [seen, setSeen] = useState(t?.version ?? 0);
  const f = useFeatures();
  const [notes, setNotes] = useState(0);
  const [past, setPast] = useState<TaskHistoryItem[]>([]);
  const told = useTold(t);
  const { alarm, moving, onShown } = useAlarm(t);
  if (!t) return <aside className="card"><div className="in"><div className="empty"><b>Заявка не выбрана</b>Выберите строку в списке.</div></div></aside>;
  const then = (go: (text: string) => void) => (text: string) => { setSeen(t.version + 1); go(text); };
  const report = <CardReports t={t} now={st.now} tick={reportTick} onOpen={onReport} />;
  const talk = <Talk t={t} now={st.now} at={st.tasks.at} canAct={can.task('tasks.assign', t)} onDone={onReload} />;
  const result = <>{t.status === 'done' && report}<Result t={t} />{t.status === 'done' && <Photos t={t} now={st.now} />}</>;
  return (
    <>
      <div className={`shade ${open ? 'open' : ''}`} onClick={onClose} />
      <aside className={`card ${open ? 'open' : ''} ${moving ? 'moving' : ''}`} aria-label="Карточка заявки" key={t.id}>
        <button className="x" onClick={onClose} title="Закрыть">×</button>
        <div className="in">
          <div className="no"><b>№{t.number}</b> · {SOURCE[t.source.kind]}, {when(t.receivedAt, st.now)}</div>
          <Changed t={t} seen={seen} mine={told.version} onOk={() => setSeen(t.version)} />
          <Head t={t} canFix={can.task('tasks.assign', t)} onStale={onReload} onFixed={() => { setSeen(t.version + 1); onReload(); }} />
          <Words t={t} />
          {!isEmergency(t) && <EndedLine key={`e${t.version}`} taskId={t.id} now={st.now} />}
          {/* Работа сдана: главное — решить по отчёту, он выше сигналов. Идёт авария — сначала она: отчёт под ней, приёмка закрыта. */}
          {/* Житель написал: слова сразу под обращением, иначе в списке пометка есть, а в карточке их не видно. */}
          {t.residentWaiting && !alarm && talk}<PartnerEnded t={t} items={past} now={st.now} />
          {!alarm && result}
          <CardSignals t={t} can={can} at={st.tasks.at} onDone={onReload} onShown={onShown} />
          {alarm && <>{t.residentWaiting && talk}{result}</>}
          <TaskHandover t={t} now={st.now} onReload={onReload} onDone={onDone} />
          {t.address.houseId && isOpen(t) && can.in('tasks.view', t.serviceId) && <HouseNow key={`n${t.address.houseId}`} houseId={t.address.houseId} premise={t.address.premise} taskId={t.id} onOpen={onOpen} />}
          <Linked t={t} st={st} onOpen={onOpen} />
          <Facts t={t} names={st.names} now={st.now} />
          {can('services.view') && can.task('tasks.assign', t) && <Standing key={`h${t.address.houseId}:${t.workTypeId}`} t={t} st={st} can={can} />}
          {can.task('tasks.assign', t) && <><Complexity t={t} canEdit={can.task('tasks.resolve', t)} onDone={onReload} /><OfferNote key={`n${t.id}`} t={t} onDone={onReload} /><Offers t={t} now={st.now} /><Helper t={t} onDone={onReload} /></>}
          {!t.residentWaiting && talk}
          {f.residentReplies && can.task('tasks.assign', t) && <Reply key={t.id} t={t} onDone={onReload} />}
          {t.status !== 'done' && report}
          {t.status !== 'done' && <Photos t={t} now={st.now} />}
          <Notes t={t} now={st.now} onAdded={() => setNotes((n) => n + 1)} canAdd={(can.task('tasks.complete', t) || can.task('tasks.confirm', t)) && ['assigned', 'in_progress'].includes(t.status)} />
          <History key={notes} t={t} names={st.names} now={st.now} onItems={setPast} />
        </div>
        {/* Просьба передать не меняет саму заявку, поэтому и версия прежняя. */}
        <Told told={told} onOk={() => setSeen(t.version)} />
        <Heard value={told.tell}><Actions key={`${t.id}:${t.version}:${t.handover?.id ?? ''}`} t={t} st={st} can={can} alarm={alarm} onAsked={onDone} onDone={then(onDone)} onStay={then(onStay)} /></Heard>
      </aside>
    </>
  );
}
