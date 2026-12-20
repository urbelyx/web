import { useEffect, useMemo, useState } from 'react';
import { loadDirectory, loadTasks } from '../../api/load';
import type { Task } from '../../api/types';
import type { Can } from '../../app/rights';
import { useLoad } from '../../app/useLoad';
import { inTab, makeNames, sortTasks, tabsFor, type TabKey } from './model';

export interface Filters { unit: string; service: string; who: string; source: string; closed: 'today' | 'week' }
export const NO_FILTERS: Filters = { unit: '', service: '', who: '', source: '', closed: 'today' };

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
  if (t.status !== 'closed' && t.status !== 'cancelled') return true;
  const at = Date.parse(t.closedAt ?? t.createdAt);
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  return at >= (f.closed === 'today' ? start.getTime() : now - 7 * 86400000);
}

export function useTasks(can: Can) {
  const tasks = useLoad(loadTasks, 20_000);
  const dir = useLoad(() => loadDirectory(can));
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const names = useMemo(() => makeNames(dir.data), [dir.data]);
  const tabs = tabsFor(can);
  const [tab, setTab] = useState<TabKey>(tabs[0]!);
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const all = useMemo(() => tasks.data ?? [], [tasks.data]);
  const pass = (t: Task) => matches(t, q, names.unitOfHouse(t.address.houseId)) && closedOk(t, filters, now)
    && (!filters.unit || names.unitOfHouse(t.address.houseId) === filters.unit)
    && (!filters.service || t.serviceId === filters.service)
    && (!filters.who || t.assigneeId === filters.who)
    && (!filters.source || t.source.kind === filters.source);
  const list = sortTasks(all.filter((t) => inTab(tab, t, now) && pass(t)), now);
  const count = (k: TabKey) => all.filter((t) => inTab(k, t, now) && closedOk(t, NO_FILTERS, now)).length;
  const quiet = all.filter((t) => t.quiet).length;
  return { tasks, dir, names, now, tabs, tab, setTab, q, setQ, filters, setFilters, all, list, count, quiet };
}
export type TasksState = ReturnType<typeof useTasks>;
