import { useEffect, useState } from 'react';
import type { Me } from '../../api/types';
import type { Can } from '../../app/rights';
import { Icon } from '../../ui/icons';
import { Toast, useToast } from '../../ui/Toast';
import { TaskCard } from './card/TaskCard';
import { EmergencyBar } from './list/EmergencyBar';
import { Filters } from './list/Filters';
import { Fresh } from './list/Fresh';
import { Tabs } from './list/Tabs';
import { TaskTable } from './list/TaskTable';
import { useTasks } from './useTasks';
import { useKeys } from './useKeys';
import { NewTask } from './NewTask';
import { useAlert } from './useAlert';
import { AlertAsk } from './list/AlertAsk';

export function TasksScreen({ can, onNeed }: { me: Me; can: Can; onNeed: (n: number) => void }) {
  const st = useTasks(can);
  const toast = useToast();
  const [selId, setSelId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const sel = st.pool.find((t) => t.id === selId) ?? st.all.find((t) => t.id === selId) ?? st.list[0] ?? null;
  const need = st.count('need');
  useEffect(() => {
    onNeed(can('tasks.assign') ? need : 0);
    document.title = (can('tasks.assign') && need ? `(${need}) ` : '') + 'Заявки — Urbelyx';
  }, [need, can, onNeed]);
  const choose = (id: string | null) => { setSelId(id); setOpen(!!id); };
  useKeys(st.list, sel?.id ?? null, choose, () => setOpen(false));
  const alert = useAlert(st.tasks.data, can('tasks.assign'), choose);
  function afterAction(text: string) {
    const next = st.list.find((t) => t.id !== sel?.id);
    toast.say(text, sel?.id);
    choose(next?.id ?? null);
    void st.tasks.reload();
  }
  return (
    <div className="body">
      <div className="top">
        <label className="search"><Icon name="search" />
          <input id="q" placeholder={can('tasks.assign') ? 'Номер, адрес, телефон или текст' : 'Номер, адрес или текст'} aria-label="Поиск по всем заявкам" value={st.q} onChange={(e) => st.setQ(e.target.value)} />
        </label>
        <div className="r"><Fresh at={st.tasks.at} />{can('tasks.create') && <button className="btn main sm" onClick={() => setAdding(true)}>Новая заявка</button>}</div>
      </div>
      <div className="content">
        <div className="mainc">
          {can('tasks.assign') && <AlertAsk a={alert} />}
          <EmergencyBar st={st} onShow={() => st.setTab('emg')} />
          <div className="box">
            {st.searching ? <div className="found">Поиск по всем заявкам: найдено {st.list.length}{st.list.length === 200 ? ' (показаны первые 200)' : ''}. <button className="lnk" onClick={() => st.setQ('')}>Очистить</button></div> : <Tabs st={st} />}
            {st.searchFailed && <div className="err" role="status"><span>Поиск по всем заявкам сейчас не отвечает. Показаны совпадения среди заявок на экране.</span></div>}
            <Filters st={st} can={can} />
            <TaskTable st={st} selId={sel?.id ?? null} onPick={choose} />
          </div>
          {st.quiet > 0 && <p className="quiet">Старые заявки из СТЭК до запуска разбора ({st.quiet}) в списках не показаны.</p>}
        </div>
        {adding ? <NewTask st={st} onClose={() => setAdding(false)} onDone={(text, id) => { setAdding(false); toast.say(text, id); void st.tasks.reload(); }} />
          : <TaskCard key={sel?.id ?? "none"} task={sel} st={st} can={can} open={open} onClose={() => setOpen(false)} onDone={afterAction} onReload={() => void st.tasks.reload()} />}
      </div>
      <Toast t={toast} onOpen={(id) => choose(id)} />
    </div>
  );
}
