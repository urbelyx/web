import { useEffect, useMemo, useState } from 'react';
import { loadDirectory, loadQuietTotal, loadTasks, searchTasks } from '../../api/load';
import type { Task } from '../../api/types';
import type { Can } from '../../app/rights';
import { useLoad } from '../../app/useLoad';
import { firstTab, gaps, inTab, makeNames, sortTasks, tabsFor, type Gap, type TabKey } from './model';

export interface Filters { unit: string; service: string; who: string; source: string; gap: '' | 'any' | Gap; wait: boolean; closed: 'today' | 'week' }
export const NO_FILTERS: Filters = { unit: '', service: '', who: '', source: '', gap: '', wait: false, closed: 'today' };

const digits = (s: string) => s.replace(/\D/g, '');

function matches(t: Task, q: string, unitName: string | null): boolean {
  if (!q) return true;
  const s = q.toLowerCase().trim();
  const text = `${t.address.text} ${t.address.premise ?? ''} ${t.title} ${unitName ?? ''}`.toLowerCase();
  if (text.includes(s)) return true;
  const d = digits(s);
  return d.length >= 4 && digits(t.applicantPhone ?? '').includes(d);
}

function closedOk(t: Task, f: Filters, now: number): boolean {
  // Житель пожаловался после закрытия — заявка видна, пока ему не ответили.
  if (t.residentWaiting) return true;
  if (t.status !== 'closed' && t.status !== 'cancelled') return true;
  const at = Date.parse(t.closedAt ?? t.createdAt);
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  return at >= (f.closed === 'today' ? start.getTime() : now - 7 * 86400000);
}

// Поиск идёт в ядре по всем заявкам (и по старым закрытым): номер, адрес, телефон, текст.
// Пока первого ответа нет, показываем совпадения среди загруженных.
function useSearch(q: string, tick: number | null) {
  const [found, setFound] = useState<{ q: string; items: Task[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const want = q.trim();
  useEffect(() => {
    if (want.length < 2) return;
    let live = true;
    const id = setTimeout(() => {
      searchTasks(want).then((items) => { if (live) { setFound({ q: want, items }); setFailed(false); } }, () => { if (live) setFailed(true); });
    }, 350);
    return () => { live = false; clearTimeout(id); };
  }, [want, tick]);
  return { items: want.length >= 2 && found?.q === want ? found.items : null, failed: want.length >= 2 && failed };
}

export function useTasks(can: Can) {
  const tasks = useLoad(loadTasks, 20_000);
  const quietTotal = useLoad(loadQuietTotal);
  const dir = useLoad(() => loadDirectory(can));
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const names = useMemo(() => makeNames(dir.data), [dir.data]);
  const tabs = tabsFor(can);
  // Первую вкладку выбираем один раз, по первому ответу ядра; дальше её меняет только человек.
  const [picked, setTab] = useState<TabKey | null>(null);
  const tab = picked ?? tabs[0]!;
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const all = useMemo(() => tasks.data ?? [], [tasks.data]);
  // Найденные обновляются вместе со списком: после действия и каждые 20 секунд.
  const search = useSearch(q, tasks.at);
  const pool = search.items ?? all;
  const pass = (t: Task) => (search.items ? true : matches(t, q, names.unitOfHouse(t.address.houseId)) && closedOk(t, filters, now))
    && (!filters.unit || names.unitOfHouse(t.address.houseId) === filters.unit)
    && (!filters.service || t.serviceId === filters.service)
    && (!filters.who || t.assigneeId === filters.who)
    && (!filters.source || t.source.kind === filters.source)
    && (!filters.wait || !!t.wait)
    && (!filters.gap || (filters.gap === 'any' ? gaps(t, names).length > 0 : gaps(t, names).includes(filters.gap)));
  // При поиске вкладка не важна: показываем все найденные.
  const list = sortTasks(pool.filter((t) => (search.items ? true : inTab(tab, t, now)) && pass(t)), now);
  const count = (k: TabKey) => all.filter((t) => inTab(k, t, now) && closedOk(t, NO_FILTERS, now)).length;
  if (picked === null && tasks.data) setTab(firstTab(tabs, count, can.org('tasks.handover')));
  // «Житель написал» нужна, только когда есть кому отвечать.
  const shown = tabs.filter((k) => k !== 'wrote' || k === tab || count(k) > 0);
  const quiet = quietTotal.data ?? 0;
  const searching = search.items !== null;
  return { tasks, dir, names, now, tabs, shown, tab, setTab, q, setQ, filters, setFilters, all, pool, list, count, quiet, searching, searchFailed: search.failed };
}
export type TasksState = ReturnType<typeof useTasks>;
