import type { Can } from '../../../app/rights';
import { gaps } from '../model';
import { NO_FILTERS, type Filters as F, type TasksState } from '../useTasks';

function Pick({ value, label, options, onChange }: { value: string; label: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <select value={value} className={value ? 'set' : ''} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      <option value="">{label}</option>
      {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
    </select>
  );
}

export function Filters({ st }: { st: TasksState; can: Can }) {
  const f = st.filters;
  const set = (patch: Partial<F>) => st.setFilters({ ...f, ...patch });
  const d = st.dir.data;
  const units = [...new Set(d?.houseService.map((h) => h.serviceId))].filter((id) => d?.services.some((s) => s.id === id)).map((id) => [st.names.service(id), st.names.service(id)] as [string, string]).sort();
  const services = (d?.services ?? []).filter((s) => !s.isDefault).map((s) => [s.id, s.title] as [string, string]);
  const people = (d?.people ?? []).filter((p) => st.all.some((t) => t.assigneeId === p.id)).map((p) => [p.id, p.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1]));
  const gapCount = st.all.filter((t) => gaps(t, st.names).length > 0).length;
  const any = f.unit || f.service || f.who || f.source || f.gap || f.wait;
  const waits = st.all.filter((t) => t.wait).length;
  // Отложенные бывают только среди назначенных и начатых: на других вкладках список оказался бы пустым.
  const onlyWaiting = () => { set({ wait: !f.wait }); if (!f.wait && st.tab !== 'all') st.setTab('work'); };
  return (
    <div className="filters">
      <button className={`chip ${f.gap ? 'on' : ''}`} aria-pressed={!!f.gap} title="Без вида работ, без уточнения или дом не за ЖЭУ"
        onClick={() => set({ gap: f.gap ? '' : 'any' })}>Нужно уточнить{gapCount > 0 && <i>{gapCount}</i>}</button>
      {(waits > 0 || f.wait) && <button className={`chip ${f.wait ? 'on' : ''}`} aria-pressed={f.wait} title="Отложенные с причиной и днём возврата" onClick={onlyWaiting}>Ждут{waits > 0 && <i>{waits}</i>}</button>}
      {units.length > 1 && <Pick value={f.unit} label="Все ЖЭУ" options={units} onChange={(v) => set({ unit: v })} />}
      <Pick value={f.service} label="Все службы" options={services} onChange={(v) => set({ service: v })} />
      <Pick value={f.who} label="Все исполнители" options={people} onChange={(v) => set({ who: v })} />
      <Pick value={f.source} label="Все источники" options={[['call', 'Звонок'], ['messenger', 'MAX'], ['manual', 'Вручную']]} onChange={(v) => set({ source: v })} />
      <select value={f.closed} onChange={(e) => set({ closed: e.target.value as F['closed'] })} aria-label="Закрытые и отменённые за">
        <option value="today">Закрытые: сегодня</option>
        <option value="week">Закрытые: 7 дней</option>
      </select>
      {any && <button className="lnk" onClick={() => st.setFilters({ ...NO_FILTERS, closed: f.closed })}>Сбросить</button>}
    </div>
  );
}
