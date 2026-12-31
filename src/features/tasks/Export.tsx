import { useState } from 'react';
import { errorText } from '../../api/errors';
import { csv, download, tasksForPeriod } from '../../api/exportTasks';
import type { Task } from '../../api/types';
import { flat } from './format';
import { RESOLUTION, STATUS, SOURCE, clarification, type Names } from './model';
import type { TasksState } from './useTasks';

const two = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const dt = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()} ${two(d.getHours())}:${two(d.getMinutes())}`;
};

const HEAD = ['№', 'Поступила', 'Откуда', 'Адрес', 'Помещение', 'ЖЭУ дома', 'Вид работ', 'Уточнение', 'Служба', 'Исполнитель', 'Состояние', 'Срок', 'Закрыта', 'Результат', 'Организация', 'Итог'];

export function rows(items: Task[], n: Names): (string | number | null)[][] {
  return [HEAD, ...items.map((t) => {
    const wt = n.workType(t.workTypeId) || t.workTypeTitle || '';
    return [t.number, dt(t.receivedAt), SOURCE[t.source.kind] ?? '', t.address.text, flat(t.address.premise), n.unitOfHouse(t.address.houseId) ?? '',
      wt, clarification(t, wt) ?? '', n.service(t.serviceId, t.serviceName), n.person(t.assigneeId, t.assigneeName), STATUS[t.status][0], dt(t.dueAt), dt(t.closedAt),
      t.resolution ? (RESOLUTION[t.resolution] ?? '') : t.status === 'closed' ? 'Работа выполнена' : '', t.referral?.partnerTitle ?? '',
      t.resultNote ?? t.cancelReason ?? ''];
  })];
}

/** Выгрузка заявок за период в файл для Excel. Телефоны жителей в файл не попадают. */
export function Export({ st, onClose }: { st: TasksState; onClose: () => void }) {
  const today = new Date();
  const [from, setFrom] = useState(ymd(new Date(today.getFullYear(), today.getMonth(), 1)));
  const [to, setTo] = useState(ymd(today));
  const [svc, setSvc] = useState('');
  const [busy, setBusy] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const ok = from && to && from <= to;
  async function go() {
    setBusy(0); setMsg(null);
    try {
      const end = new Date(`${to}T00:00:00`); end.setDate(end.getDate() + 1);
      const r = await tasksForPeriod(new Date(`${from}T00:00:00`), end, svc || undefined, setBusy);
      download(`zayavki_${from}_${to}.csv`, csv(rows(r.items, st.names)));
      setMsg(`Выгружено заявок: ${r.items.length}.${r.cut ? ' Это первые 10 000, сузьте период.' : ''}`);
    } catch (e) {
      setMsg(errorText(e));
    } finally { setBusy(null); }
  }
  return (
    <aside className="card open" aria-label="Выгрузка заявок">
      <button className="x" onClick={onClose} title="Закрыть">×</button>
      <div className="in form">
        <h2>Выгрузка заявок</h2>
        <p className="dim">Файл открывается в Excel. Берутся заявки, поступившие за период, в любом состоянии. Телефонов жителей в файле нет.</p>
        <div className="two">
          <label>С<input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
          <label>По<input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
        <label>Служба<select value={svc} onChange={(e) => setSvc(e.target.value)}>
          <option value="">все</option>
          {st.dir.data?.services.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select></label>
        {msg && <div className="note" role="status">{msg}</div>}
      </div>
      <div className="foot"><button className="btn main" disabled={!ok || busy !== null} onClick={() => void go()}>{busy !== null ? `Собираю… ${busy}` : 'Скачать файл'}</button></div>
    </aside>
  );
}
