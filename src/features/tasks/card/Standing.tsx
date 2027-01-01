import { useState } from 'react';
import { errorText } from '../../../api/errors';
import { partners, standing, type HouseStanding } from '../../../api/partners';
import type { Task } from '../../../api/types';
import type { Can } from '../../../app/rights';
import { useLoad } from '../../../app/useLoad';
import { hasOthers, RecordLines } from '../../houses/Records';
import { useRun } from '../actions/useRun';
import { since, when } from '../format';
import type { TasksState } from '../useTasks';

const whose = (s: HouseStanding) => (s.kind === 'own' ? 'наш' : s.kind === 'foreign' ? (s.partner?.title ?? 'другой организации, какой именно, неизвестно') : 'неясно, решает диспетчер');

function Decide({ houseId, s, onSaved, onBack }: { houseId: string; s: HouseStanding; onSaved: () => void; onBack: () => void }) {
  const list = useLoad(() => partners.list());
  const [who, setWho] = useState('');
  const [basis, setBasis] = useState('');
  const r = useRun();
  const body = () => ({ basis: basis.trim(), ...(who === 'own' || who === 'by_records' ? { kind: who } as const : { kind: 'partner' as const, partnerId: who }) });
  return (
    <div className="form">
      <label>Чей дом<select value={who} onChange={(e) => setWho(e.target.value)}>
        <option value="">Выберите</option>
        <option value="own">Наш</option>
        {list.data?.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
        {s.source === 'decision' && <option value="by_records">Снять решение, смотреть по СТЭК</option>}
      </select></label>
      <label>Откуда известно<input maxLength={500} value={basis} onChange={(e) => setBasis(e.target.value)} /></label>
      <div className="dim">Решение действует на все новые заявки этого адреса. Эту заявку передайте сами.</div>
      {list.error != null && <div className="note" role="alert">{errorText(list.error)}</div>}
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <div className="row">
        <button className="btn sm main" disabled={!who || !basis.trim() || r.busy} onClick={() => void r.run(() => standing.decide(houseId, body()), onSaved)}>Сохранить</button>
        <button className="btn sm" onClick={onBack}>Отмена</button>
      </div>
    </div>
  );
}

function History({ s, now }: { s: HouseStanding; now: number }) {
  if (!s.history.length) return null;
  return (
    <details><summary>Прежние решения: {s.history.length}</summary>
      {s.history.map((h) => <div key={h.id}>{h.kind === 'own' ? 'наш' : h.partnerTitle}, {since(h.validFrom, now)}{h.validTo ? ` по ${when(h.validTo, now)}` : ''}. {h.basis}{h.createdByName ? ` · ${h.createdByName}` : ''}</div>)}
    </details>
  );
}

// Чей дом и кто на нём работает. Это разные вещи: управляющая организация и договорённости показаны отдельно.
export function Standing({ t, st, can }: { t: Task; st: TasksState; can: Can }) {
  const houseId = t.address.houseId;
  const s = useLoad(() => standing.get(houseId!, t.workTypeId), 0, !!houseId);
  const [edit, setEdit] = useState(false);
  if (!houseId) return null;
  if (s.error != null) return <div className="stand dim">Не удалось узнать, чей дом. <button className="lnk" onClick={() => void s.reload()}>Повторить</button></div>;
  if (!s.data) return null;
  const d = s.data;
  return (
    <section className="stand" aria-label="Чей дом">
      <div><b>Дом:</b> <span className={d.kind === 'own' ? '' : 'gap'}>{whose(d)}</span>{d.source === 'decision' && <span className="dim"> · решил диспетчер</span>}
        {can.org('tasks.assign') && !edit && <button className="lnk" onClick={() => setEdit(true)}>{d.kind === 'unclear' ? 'Решить' : 'Изменить'}</button>}</div>
      {d.kind === 'own' && !d.serviceId && !d.serving.some((a) => a.performer === 'us') && <div className="gap">ЖЭУ не указано. Определите участок и передайте заявку ему.</div>}
      {d.serving.map((a) => (
        <div key={a.id}><b>Работает:</b> {a.performer === 'us' ? (st.names.service(a.serviceId) || 'наш участок') : a.partnerTitle}{a.emergencyOnly ? ', только аварии' : ''}{a.validTo ? `, по ${new Date(a.validTo).toLocaleDateString('ru-RU')}` : ''}</div>
      ))}
      {hasOthers(d) && <details><summary>Записи СТЭК по адресу: {d.records.length}</summary><RecordLines items={d.records} /></details>}
      {edit ? <Decide houseId={houseId} s={d} onBack={() => setEdit(false)} onSaved={() => { setEdit(false); void s.reload(); }} /> : <History s={d} now={st.now} />}
    </section>
  );
}
