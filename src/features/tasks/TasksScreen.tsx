import { useEffect, useState } from 'react';
import type { Can } from '../../app/rights';
import { brand } from '../../ui/brand';
import { Icon } from '../../ui/icons';
import { Toast, useToast } from '../../ui/Toast';
import { TaskCard } from './card/TaskCard';
import { EmergencyBar } from './list/EmergencyBar';
import { Filters } from './list/Filters';
import { Fresh } from './list/Fresh';
import { Tabs } from './list/Tabs';
import { DoneTable } from './list/DoneTable';
import { TaskTable } from './list/TaskTable';
import { Mass } from './list/Mass';
import { useMoving } from './list/useMoving';
import { usePicks } from './list/usePicks';
import { useTasks } from './useTasks';
import { useDoneList } from './useDoneList';
import { useKeys } from './useKeys';
import { NewTask } from './NewTask';
import { useDraft } from './drafts';
import type { Task } from '../../api/types';
import { Export } from './Export';
import { useAlert } from './useAlert';
import { AlertAsk } from './list/AlertAsk';
import { Undelivered } from './list/Undelivered';
import { Unparsed } from './list/Unparsed';
import { useUnparsed } from './useUnparsed';
import { WaitingReports } from './reports/Lists';
import { ReportSide } from './reports/ReportSide';
import { useReport } from './reports/useReport';
import { heldBy, type Away } from '../away/away';
import { AwayBar } from '../away/AwayBar';
import { Handout } from '../away/Handout';
import { loadAway } from '../away/load';
import { taskById } from '../../api/houseNow';
import { useLoad } from '../../app/useLoad';
import { errorText } from '../../api/errors';

type Side = 'new' | 'export' | null;
type Report = ReturnType<typeof useReport>;
type AwayState = ReturnType<typeof useAway>;

function Top({ st, can, onSide }: { st: ReturnType<typeof useTasks>; can: Can; onSide: (s: Side) => void }) {
  const draft = !!useDraft('new');
  return (
    <div className="top">
      <label className="search"><Icon name="search" />
        <input id="q" placeholder={can('tasks.assign') ? 'Номер, адрес, телефон или текст' : 'Номер, адрес или текст'} aria-label="Поиск по всем заявкам" value={st.q} onChange={(e) => st.setQ(e.target.value)} />
      </label>
      <div className="r"><Fresh at={st.tasks.at} calls={can.org('tasks.view') ? st.tasks.data : null} now={st.now} /><button className="btn sm" onClick={() => onSide('export')}>Выгрузить</button>{can('tasks.create') && <button className="btn main sm" onClick={() => onSide('new')}>{draft ? 'Продолжить заявку' : 'Новая заявка'}</button>}</div>
    </div>
  );
}

/** Над списком: аварии и сообщения жителей, которым нужен человек. */
function Above({ st, can, alert, unread, away, rep, onAway, onOpen }: { st: ReturnType<typeof useTasks>; can: Can; alert: ReturnType<typeof useAlert>; unread: ReturnType<typeof useUnparsed>; away: AwayState; rep: Report; onAway: (w: Away) => void; onOpen: (id: string) => void }) {
  return <>
    {can('tasks.assign') && <AlertAsk a={alert} />}
    <EmergencyBar st={st} onShow={() => st.setTab('emg')} />
    <Unparsed data={unread.data} onTask={unread.onTask} />
    {can('tasks.assign') && <Undelivered onOpen={onOpen} />}
    <AwayBar held={away.held} failed={away.failed} now={st.now} onOpen={onAway} />
    <WaitingReports tick={rep.tick} onOpen={(id) => { away.setWho(null); rep.open(id); }} />
  </>;
}

/** Кто отсутствует и какие заявки за ним остались; кому сейчас раздаём. Нужно только тому, кто вправе назначать. */
function useAway(st: ReturnType<typeof useTasks>, can: Can) {
  const data = useLoad(loadAway, 60_000, can('tasks.assign') && can('people.view') && can('services.view'));
  const [who, setWho] = useState<Away | null>(null);
  return { who, setWho, failed: data.error != null && !data.data, held: heldBy(data.data ?? [], st.all, (t) => can.task('tasks.assign', t)) };
}

/** На месте карточки: отчёт с телефона или раздача заявок отсутствующего. */
function Instead({ rep, away, can, onDone }: { rep: Report; away: AwayState; can: Can; onDone: (text: string, taskId?: string) => void }) {
  if (rep.id) return <ReportSide key={rep.id} id={rep.id} onClose={rep.close} onDone={(text, taskId) => { rep.changed(); onDone(text, taskId); }} />;
  if (!away.who) return null;
  return <Handout key={away.who.id} who={away.who} can={can} onClose={() => away.setWho(null)} onDone={(text, left) => { if (!left) away.setWho(null); onDone(text); }} />;
}

/** Какая заявка открыта. fresh — только что созданная: её карточка открывается сразу, не дожидаясь списка. */
function useSelected(st: ReturnType<typeof useTasks>, first: string | null) {
  const [selId, setSelId] = useState<string | null>(first);
  const [open, setOpen] = useState(first !== null);
  const [fresh, setFresh] = useState<Task | null>(null);
  const known = st.pool.find((t) => t.id === selId) ?? st.all.find((t) => t.id === selId) ?? (fresh?.id === selId ? fresh : null);
  return { sel: known ?? st.list[0] ?? null, chosen: known !== null, setSelId, open, setOpen, setFresh };
}

/** Открыть заявку по номеру записи. Могла появиться после загрузки списка: тогда берём её у ядра, чужую карточку вместо неё не показываем. */
function opener(st: ReturnType<typeof useTasks>, setFresh: (t: Task) => void, choose: (id: string) => void, say: (text: string) => void) {
  return (id: string) => {
    if ([...st.pool, ...st.all].some((t) => t.id === id)) return choose(id);
    taskById(id).then((t) => { setFresh(t); choose(id); void st.tasks.reload(); }, (e: unknown) => say(`Заявка не открылась. ${errorText(e)}`));
  };
}

/** Сколько заявок ждёт человека — в меню и в заголовке вкладки. */
function useNeed(need: number, onNeed: (n: number) => void) {
  useEffect(() => {
    onNeed(need);
    document.title = (need ? `(${need}) ` : '') + `Заявки — ${brand}`;
  }, [need, onNeed]);
}

export function TasksScreen({ can, first = null, onNeed }: { can: Can; first?: string | null; onNeed: (n: number) => void }) {
  const { st, on: accepting } = useDoneList(useTasks(can));
  const toast = useToast();
  const { sel, chosen, setSelId, open, setOpen, setFresh } = useSelected(st, first);
  const [side, setSide] = useState<Side>(null);
  const rep = useReport();
  const away = useAway(st, can);
  const unread = useUnparsed(can, () => { rep.close(); away.setWho(null); setSide('new'); });
  useNeed(can('tasks.assign') ? st.count('need') : 0, onNeed);
  const choose = (id: string | null) => { setSelId(id); setOpen(!!id); rep.close(); away.setWho(null); if (id) setSide(null); };
  const openAny = opener(st, setFresh, choose, toast.say);

  useKeys(st.list, sel?.id ?? null, choose, () => { setOpen(false); rep.close(); });
  const picks = usePicks();
  const alert = useAlert(st.tasks.data, can('tasks.assign'), choose);
  const cls = useMoving(st, chosen, unread.data.data?.items.length ?? 0);
  // stay — дело по этой заявке продолжается (начали работу, организация ответила): у соседней на том же месте та же кнопка, нажмут её вместо своей.
  function after(text: string, stay: boolean) {
    toast.say(text, stay ? undefined : sel?.id);
    choose((stay ? sel : st.list.find((t) => t.id !== sel?.id))?.id ?? null);
    void st.tasks.reload();
  }
  function created(text: string, t: Task, here: boolean) {
    setFresh(t);
    toast.say(text, here ? undefined : t.id);
    if (here) choose(t.id);
    void Promise.all([st.tasks.reload(), unread.data.reload()]);
  }
  return (
    <div className="body">
      <Top st={st} can={can} onSide={(s) => { rep.close(); away.setWho(null); unread.forget(); setSide(s); }} />
      <div className={cls.content}>
        <div className={cls.list}>
          <Above st={st} can={can} alert={alert} unread={unread} away={away} rep={rep} onAway={(w) => { rep.close(); setSide(null); away.setWho(w); }} onOpen={openAny} />
          <div className="box">
            {st.searching ? <div className="found">Поиск по всем заявкам: найдено {st.list.length}{st.list.length === 200 ? ' (показаны первые 200)' : ''}. <button className="lnk" onClick={() => st.setQ('')}>Очистить</button></div> : <Tabs st={st} />}
            {st.searchFailed && <div className="err" role="status"><span>Поиск по всем заявкам сейчас не отвечает. Показаны совпадения среди заявок на экране.</span></div>}
            <Filters st={st} can={can} />
            {picks.ids.size > 0 && <Mass st={st} can={can} picked={st.pool.filter((t) => picks.ids.has(t.id))} onDrop={(ids) => picks.set(ids, false)} onClear={picks.clear} onDone={(text) => { toast.say(text); void st.tasks.reload(); }} />}
            {accepting && !st.tasks.error ? <DoneTable st={st} can={can} selId={sel?.id ?? null} onPick={choose} /> : <TaskTable st={st} selId={sel?.id ?? null} onPick={choose} picks={can('tasks.assign') ? picks : undefined} />}
          </div>
          {st.quiet > 0 && <p className="quiet">Старые заявки из СТЭК до запуска разбора ({st.quiet}) в списках не показаны.</p>}
        </div>
        {rep.id || away.who ? <Instead rep={rep} away={away} can={can} onDone={(text, taskId) => { toast.say(text, taskId); void st.tasks.reload(); }} />
          : side === 'export' ? <Export st={st} onClose={() => setSide(null)} />
          : side === 'new' ? <NewTask key={unread.from?.id ?? 'new'} from={unread.from} st={st} can={can} onClose={() => setSide(null)} onDone={created} onOpen={openAny} />
          : <TaskCard key={sel?.id ?? "none"} task={sel} st={st} can={can} open={open} onClose={() => setOpen(false)} onDone={(x) => after(x, false)} onStay={(x) => after(x, true)} onReload={() => void st.tasks.reload()} reportTick={rep.tick} onReport={rep.open} onOpen={openAny} />}
      </div>
      <Toast t={toast} onOpen={openAny} />
    </div>
  );
}
