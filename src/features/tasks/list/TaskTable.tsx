import { useState } from 'react';
import { errorText } from '../../../api/errors';
import { NO_FILTERS, type TasksState } from '../useTasks';
import { Elsewhere } from './Elsewhere';
import { Row } from './Row';

export interface Picks { ids: Set<string>; toggle: (id: string) => void; set: (ids: string[], on: boolean) => void }

const SKELETON = Array.from({ length: 8 }, (_, i) => (
  <tr key={i} className="sk"><td className="hide"><div /></td><td><div /><div /></td><td><div /><div /></td><td><div /></td><td><div /></td></tr>
));

function Empty({ st, cols }: { st: TasksState; cols: number }) {
  const filtered = st.q || st.filters.unit || st.filters.service || st.filters.who || st.filters.source || st.filters.gap || st.filters.wait;
  return (
    <tr><td colSpan={cols} style={{ height: 'auto' }}><div className="empty">
      {filtered ? <><b>По этим условиям заявок нет</b><button className="lnk" onClick={() => { st.setQ(''); st.setFilters(NO_FILTERS); }}>Сбросить поиск и фильтры</button></>
        : <Elsewhere st={st} none={st.tab === 'need' ? <><b>Все заявки разобраны</b>Новые звонки и сообщения появятся здесь сами.</> : <b>Заявок нет</b>} />}
    </div></td></tr>
  );
}

export function TaskTable({ st, selId, onPick, picks }: { st: TasksState; selId: string | null; onPick: (id: string) => void; picks?: Picks }) {
  const [per, setPer] = useState(25);
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(st.list.length / per));
  const p = Math.min(page, pages);
  const shown = st.list.slice((p - 1) * per, p * per);
  const first = st.tasks.loading && !st.tasks.data;
  const allOn = shown.length > 0 && shown.every((t) => picks?.ids.has(t.id));
  return (
    <>
      {st.tasks.error != null && (
        <div className="err" role="alert"><span><b>Нет связи с сервером.</b> {st.tasks.data ? 'Показан последний полученный список. ' : ''}{errorText(st.tasks.error, '')} Пробуем снова каждые 20 секунд.</span>
          <button className="btn sm" onClick={() => void st.tasks.reload()}>Повторить сейчас</button></div>
      )}
      <table>
        <thead><tr>{picks && <th className="pick"><input type="checkbox" aria-label="Отметить все на странице" checked={allOn} onChange={() => picks.set(shown.map((t) => t.id), !allOn)} /></th>}<th className="hide" style={{ width: 124 }}>Поступила</th><th>Адрес</th><th>Что сделать</th><th style={{ width: 132 }}>Осталось</th><th style={{ width: 200 }}>Состояние</th></tr></thead>
        <tbody>
          {first ? SKELETON : shown.length ? shown.map((t) => <Row key={t.id} t={t} all={st.all} names={st.names} now={st.now} on={t.id === selId} onPick={onPick}
            check={picks && { on: picks.ids.has(t.id), toggle: () => picks.toggle(t.id) }} />) : <Empty st={st} cols={picks ? 6 : 5} />}
        </tbody>
      </table>
      {st.list.length > 10 && (
        <div className="pager">
          <label>По <select value={per} onChange={(e) => { setPer(+e.target.value); setPage(1); }}>{[10, 25, 50, 100].map((x) => <option key={x}>{x}</option>)}</select></label>
          <span>{(p - 1) * per + 1}–{Math.min(p * per, st.list.length)} из {st.list.length}</span>
          <span className="pp">
            <button disabled={p <= 1} onClick={() => setPage(p - 1)} title="Назад">‹</button>
            {Array.from({ length: pages }, (_, k) => <button key={k} className={p === k + 1 ? 'on' : ''} onClick={() => setPage(k + 1)}>{k + 1}</button>)}
            <button disabled={p >= pages} onClick={() => setPage(p + 1)} title="Дальше">›</button>
          </span>
        </div>
      )}
    </>
  );
}
