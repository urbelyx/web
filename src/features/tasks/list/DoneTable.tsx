import type { Task } from '../../../api/types';
import type { Can } from '../../../app/rights';
import { duration, flat, when } from '../format';
import { isEmergency } from '../model';
import { NO_FILTERS, type TasksState } from '../useTasks';
import { Elsewhere } from './Elsewhere';
import { shortAddress } from './Row';

/** Напомнили начальнику, попала в сводку директору: сроки считает ядро по правилам организации. */
const LEVEL = { waiting: '', reminded: 't-soon', digest: 't-late' };

interface RowProps { t: Task; st: TasksState; own: boolean; on: boolean; onPick: (id: string) => void }

function DoneRow({ t, st, own, on, onPick }: RowProps) {
  const at = t.doneAt;
  const wait = t.review?.responsible.map((p) => p.name).join(', ');
  const who = st.names.person(t.assigneeId, t.assigneeName) || '—';
  return (
    <tr tabIndex={-1} data-id={t.id} className={`${on ? 'on' : ''} ${isEmergency(t) ? 'emg' : ''}`} onClick={() => onPick(t.id)}>
      <td className="hide" style={{ width: 124 }}><b>{at ? when(at, st.now) : '—'}</b><small>№{t.number}</small></td>
      <td><b title={t.address.text}>{[shortAddress(t.address.text), flat(t.address.premise)].filter(Boolean).join(', ')}</b><small>{st.names.service(t.serviceId, t.serviceName)}</small></td>
      <td title={t.resultNote ?? ''}><b className="wt">{t.title}</b><small>{t.resultNote ? `Отчёт: ${t.resultNote}` : <span className="gap">без отчёта</span>}{t.photoCount ? ` · фото ${t.photoCount}` : ''}</small></td>
      <td style={{ width: 186 }}><b>{who}</b>{own && <small className="gap">ваша работа, принимает другой</small>}</td>
      <td style={{ width: 160 }}>{at ? <span className={LEVEL[t.review?.level ?? 'waiting']}>{duration(Math.round((st.now - Date.parse(at)) / 60000))}</span> : <span className="dim">неизвестно</span>}{wait && <small title={wait}>{wait}</small>}</td>
    </tr>
  );
}

/** Отдельный список: работы сданы и ждут приёмки. Сверху возможные аварии, затем кто ждёт дольше. */
export function DoneTable({ st, can, selId, onPick }: { st: TasksState; can: Can; selId: string | null; onPick: (id: string) => void }) {
  const filtered = st.q || st.filters.unit || st.filters.service || st.filters.who || st.filters.source || st.filters.gap || st.filters.wait;
  const first = st.tasks.loading && !st.tasks.data;
  return (
    <table aria-label="Работы, ожидающие приёмки">
      <thead><tr><th className="hide" style={{ width: 124 }}>Сдана</th><th>Адрес</th><th>Что сделано</th><th style={{ width: 186 }}>Кто сделал</th><th style={{ width: 160 }}>Ждёт</th></tr></thead>
      <tbody>
        {st.list.length ? st.list.map((t) => <DoneRow key={t.id} t={t} st={st} own={can.self(t.assigneeId)} on={t.id === selId} onPick={onPick} />)
          : <tr><td colSpan={5} style={{ height: 'auto' }}><div className="empty">{first ? 'Загрузка…' : filtered ? <><b>По этим условиям работ нет</b><button className="lnk" onClick={() => { st.setQ(''); st.setFilters(NO_FILTERS); }}>Сбросить поиск и фильтры</button></> : <Elsewhere st={st} none={<><b>Всё принято</b>Работы появятся здесь, когда исполнитель сдаст отчёт.</>} />}</div></td></tr>}
      </tbody>
    </table>
  );
}
