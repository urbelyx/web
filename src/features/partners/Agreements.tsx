import { useState } from 'react';
import { partners, type Agreement, type Partner } from '../../api/partners';
import type { Service, WorkType } from '../../api/types';
import { useRun } from '../tasks/actions/useRun';
import { AgreementForm, today } from './AgreementForm';

const day = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString('ru-RU');
interface Refs { services: Service[]; workTypes: WorkType[] }

function where(a: Agreement): string {
  if (a.houses === 'listed') return `дома по списку: ${a.houseIds.length}`;
  return a.houses === 'partner' ? 'все дома этой организации' : 'все наши дома';
}

function works(a: Agreement, workTypes: WorkType[]): string {
  const names = a.workTypeIds?.map((id) => workTypes.find((w) => w.id === id)?.title ?? 'вид работ') ?? ['все виды работ'];
  return `${names.join(', ')}${a.emergencyOnly ? ', только аварии' : ''}`;
}

function Row({ a, services, workTypes, onSaved }: Refs & { a: Agreement; onSaved: (t: string) => void }) {
  const [end, setEnd] = useState('');
  const r = useRun();
  const over = !!a.validTo && a.validTo < today();
  const who = a.performer === 'partner' ? a.partnerTitle : (services.find((s) => s.id === a.serviceId)?.title ?? 'наш участок по дому');
  return (
    <tr className={over ? 'off' : ''}>
      <td><b>{a.partnerTitle ?? 'Наша организация'}</b><small>{where(a)}</small></td>
      <td><b>{who}</b><small>{works(a, workTypes)}</small>{a.referralAllowed && <small>принимает обращения от нас</small>}</td>
      <td>с {day(a.validFrom)}{a.validTo ? ` по ${day(a.validTo)}` : ', без срока'}{over && <small>закончилась</small>}{r.error && <small className="t-late">{r.error}</small>}</td>
      <td>{a.basis}</td>
      <td className="ops" style={{ width: 230 }}>{over ? null : end ? <div className="row2">
        <input className="sel" type="date" aria-label="Последний день" min={a.validFrom} value={end} onChange={(e) => setEnd(e.target.value || today())} />
        <button className="btn sm main" disabled={r.busy} onClick={() => void r.run(() => partners.endAgreement(a.id, end), () => { setEnd(''); onSaved('Дата окончания записана'); })}>Записать</button>
      </div> : <button className="lnk" onClick={() => setEnd(today())}>Закончить</button>}</td>
    </tr>
  );
}

// Кто на каких домах работает: организация, дома, служба, виды работ, срок. Прошлые остаются в списке.
export function Agreements({ items, list, services, workTypes, onSaved }: Refs & { items: Agreement[]; list: Partner[]; onSaved: (t: string) => void }) {
  const [add, setAdd] = useState(false);
  return (
    <div className="box">
      <h1 className="h">Кто на каких домах работает</h1>
      <p className="hint">Чей дом и кто на нём работает — разные вещи. Для своего дома можно задать службу на отдельные виды работ, остальное идёт его участку. Записывайте только подтверждённое: передачи из СТЭК договорённостью не считаются. Запись не правится, её заканчивают датой и заводят новую.</p>
      <table>
        <thead><tr><th>Организация и дома</th><th>Кто работает</th><th>Срок</th><th>Основание</th><th style={{ width: 230 }} /></tr></thead>
        <tbody>
          {items.length ? items.map((a) => <Row key={a.id} a={a} services={services} workTypes={workTypes} onSaved={onSaved} />)
            : <tr><td colSpan={5}><div className="empty"><b>Договорённостей нет</b>Заявки идут прежним порядком.</div></td></tr>}
        </tbody>
      </table>
      <div className={add ? 'formbox' : 'addrow'}>{add ? <AgreementForm list={list} services={services} workTypes={workTypes} onBack={() => setAdd(false)} onSaved={(t) => { setAdd(false); onSaved(t); }} />
        : <button className="btn sm" onClick={() => setAdd(true)}>Добавить договорённость</button>}</div>
    </div>
  );
}
