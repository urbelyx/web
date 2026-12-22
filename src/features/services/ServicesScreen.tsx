import { useState } from 'react';
import { admin } from '../../api/admin';
import { errorText } from '../../api/errors';
import type { Service, WorkType } from '../../api/types';
import { useLoad } from '../../app/useLoad';
import { Toast, useToast } from '../../ui/Toast';
import { useRun } from '../tasks/actions/useRun';
import { AddService, AddWorkType } from './Add';

const DELIVERY: Record<Service['deliveryMode'], string> = {
  on_duty: 'Сразу дежурному', via_master: 'В очередь, назначает мастер', manual: 'В очередь, назначает диспетчер или начальник',
};

async function loadAll() {
  const [services, workTypes] = await Promise.all([admin.services(), admin.workTypes()]);
  return { services, workTypes };
}

const num = (s: string) => (s.trim() === '' ? null : Math.max(1, Math.round(Number(s))));
const hours = (min: number | null) => (min == null ? '' : String(Math.round((min / 60) * 10) / 10));

function ServiceRow({ s, onSaved }: { s: Service; onSaved: (t: string) => void }) {
  const [mode, setMode] = useState(s.deliveryMode);
  const [taken, setTaken] = useState(s.escalation.notTakenMinutes == null ? '' : String(s.escalation.notTakenMinutes));
  const [dir, setDir] = useState(hours(s.escalation.directorAfterMinutes));
  const [phone, setPhone] = useState(s.phone ?? '');
  const r = useRun();
  const dirMin = dir.trim() === '' ? null : Math.max(1, Math.round(Number(dir) * 60));
  const dirty = phone.trim() !== (s.phone ?? '') || mode !== s.deliveryMode || num(taken) !== s.escalation.notTakenMinutes || dirMin !== s.escalation.directorAfterMinutes;
  const save = () => r.run(() => admin.updateService(s.id, { phone: phone.trim() || null, deliveryMode: mode, escalation: { notTakenMinutes: num(taken), directorAfterMinutes: dirMin } }), () => onSaved(`Сохранено: ${s.title}`));
  return (
    <tr>
      <td><b>{s.title}</b>{s.isDefault && <small>сюда попадает всё, что программа не разобрала</small>}{r.error && <small className="t-late">{r.error}</small>}</td>
      <td style={{ width: 170 }}><input className="wide" aria-label="Телефон службы" inputMode="tel" maxLength={32} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="нет" /></td>
      <td><select aria-label="Как доходит заявка" value={mode} onChange={(e) => setMode(e.target.value as Service['deliveryMode'])}>{Object.entries(DELIVERY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
      <td style={{ width: 150 }}><input className="n" aria-label="Не взяли за, минут" inputMode="numeric" value={taken} onChange={(e) => setTaken(e.target.value)} placeholder="выкл." /> мин</td>
      <td style={{ width: 150 }}><input className="n" aria-label="Директору после просрочки, часов" inputMode="decimal" value={dir} onChange={(e) => setDir(e.target.value)} placeholder="выкл." /> ч</td>
      <td style={{ width: 120 }}>{dirty && <button className="btn sm main" disabled={r.busy} onClick={() => void save()}>Сохранить</button>}</td>
    </tr>
  );
}

function TypeRow({ w, services, onSaved }: { w: WorkType; services: Service[]; onSaved: (t: string) => void }) {
  const [due, setDue] = useState(hours(w.dueMinutes));
  const [svc, setSvc] = useState(w.serviceId ?? '');
  const [over, setOver] = useState(w.overHouse);
  const r = useRun();
  const dueMin = Math.max(1, Math.round(Number(due) * 60));
  const dirty = dueMin !== w.dueMinutes || (svc || null) !== (w.serviceId ?? null) || (!!svc && over) !== w.overHouse;
  const save = () => r.run(() => admin.updateWorkType(w.id, { dueMinutes: dueMin, serviceId: svc || null, overHouse: !!svc && over }), () => onSaved(`Сохранено: ${w.title}`));
  return (
    <tr>
      <td><b>{w.title}</b>{w.notification ? <small>оповещение жителям, не заявка</small> : null}{r.error && <small className="t-late">{r.error}</small>}</td>
      <td style={{ width: 150 }}><input className="n" aria-label="Срок, часов" inputMode="decimal" value={due} onChange={(e) => setDue(e.target.value)} /> ч</td>
      <td><select aria-label="Служба" value={svc} onChange={(e) => setSvc(e.target.value)}><option value="">по дому (ЖЭУ участка)</option>{services.filter((s) => !s.isDefault).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select>
        {svc && <label className="chk"><input type="checkbox" checked={over} onChange={(e) => setOver(e.target.checked)} /> Важнее участка дома</label>}
        {svc && <small>{over ? 'Всегда в эту службу, даже если дом за ЖЭУ (например, запах газа).' : 'В эту службу, только если дом не закреплён за ЖЭУ.'}</small>}</td>
      <td style={{ width: 120 }}>{dirty && Number(due) > 0 && <button className="btn sm main" disabled={r.busy} onClick={() => void save()}>Сохранить</button>}</td>
    </tr>
  );
}

// «Службы и сроки» (администратор): как заявка доходит до службы, когда поднимается выше, сроки видов работ.
export function ServicesScreen() {
  const data = useLoad(loadAll);
  const toast = useToast();
  const saved = (t: string) => { toast.say(t); void data.reload(); };
  const d = data.data;
  return (
    <div className="body">
      <div className="content">
        <div className="mainc wide">
          {data.error != null && <div className="err" role="alert"><span>{errorText(data.error)}</span></div>}
          <div className="box">
            <h1 className="h">Службы</h1>
            <p className="hint">Не взяли за N минут — заявка поднимается к мастеру; срок прошёл — к начальнику; просрочка дольше N часов — к директору. Пусто — шаг выключен.</p>
            <table>
              <thead><tr><th>Служба</th><th style={{ width: 170 }}>Телефон</th><th>Как доходит заявка</th><th style={{ width: 150 }}>Не взяли за</th><th style={{ width: 150 }}>Директору после</th><th style={{ width: 120 }} /></tr></thead>
              <tbody>{d?.services.map((s) => <ServiceRow key={`${s.id}:${s.deliveryMode}:${JSON.stringify(s.escalation)}`} s={s} onSaved={saved} />)}</tbody>
            </table>
            {d && <AddService onSaved={saved} />}
          </div>
          <div className="box">
            <h1 className="h">Виды работ и сроки</h1>
            <p className="hint">Срок считается от поступления обращения. Изменение действует на новые заявки.</p>
            <table>
              <thead><tr><th>Вид работ</th><th style={{ width: 150 }}>Срок</th><th>Служба</th><th style={{ width: 120 }} /></tr></thead>
              <tbody>{d?.workTypes.map((w) => <TypeRow key={`${w.id}:${w.dueMinutes}:${w.serviceId}:${String(w.overHouse)}`} w={w} services={d.services} onSaved={saved} />)}</tbody>
            </table>
            {d && <AddWorkType services={d.services} onSaved={saved} />}
          </div>
        </div>
      </div>
      <Toast t={toast} onOpen={() => undefined} />
    </div>
  );
}
