import { useState } from 'react';
import { admin } from '../../api/admin';
import { errorText } from '../../api/errors';
import { staffWork } from '../../api/staffWork';
import { stek } from '../../api/stek';
import type { Service } from '../../api/types';
import { useLoad } from '../../app/useLoad';
import { Toast, useToast } from '../../ui/Toast';
import { useRun } from '../tasks/actions/useRun';
import { AddService, AddWorkType } from './Add';
import { OfferRules } from './OfferRules';
import { TypeRow } from './TypeRow';

const DELIVERY: Record<Service['deliveryMode'], string> = {
  on_duty: 'Сразу дежурному', via_master: 'В очередь, назначает мастер', manual: 'В очередь, назначает диспетчер или начальник',
};

async function loadAll() {
  const [services, workTypes, specialties, settings] = await Promise.all([admin.services(), admin.workTypes(), staffWork.specialties(), stek.settings()]);
  return { services, workTypes, specialties, offers: settings.taskOffers };
}

const num = (s: string) => (s.trim() === '' ? null : Math.max(1, Math.round(Number(s))));
const hours = (min: number | null) => (min == null ? '' : String(Math.round((min / 60) * 10) / 10));

function ServiceRow({ s, offers, onSaved }: { s: Service; offers: boolean; onSaved: (t: string) => void }) {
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
      <td><select aria-label="Как доходит заявка" value={mode} onChange={(e) => setMode(e.target.value as Service['deliveryMode'])}>{Object.entries(DELIVERY).map(([k, v]) => <option key={k} value={k}>{k === 'on_duty' && offers ? 'Предложить дежурным' : v}</option>)}</select></td>
      <td style={{ width: 150 }}><input className="n" aria-label="Не взяли за, минут" inputMode="numeric" value={taken} onChange={(e) => setTaken(e.target.value)} placeholder="выкл." /> мин</td>
      <td style={{ width: 150 }}><input className="n" aria-label="Директору после просрочки, часов" inputMode="decimal" value={dir} onChange={(e) => setDir(e.target.value)} placeholder="выкл." /> ч</td>
      <td style={{ width: 120 }}>{dirty && <button className="btn sm main" disabled={r.busy} onClick={() => void save()}>Сохранить</button>}</td>
    </tr>
  );
}

// Правила предложения — только при включённой возможности и у служб «Сразу дежурному»: остальные раздаёт человек.
function OffersBox({ services, onSaved }: { services: Service[]; onSaved: (t: string) => void }) {
  const list = services.filter((s) => s.deliveryMode === 'on_duty' && s.offers);
  return (
    <div className="box pad">
      <h2>Предложение заявок дежурным</h2>
      <p className="dim small">Действует в службах «Предложить дежурным»: первым принял — его заявка. Минуты считаются от первого предложения.</p>
      {!list.length && <p>Таких служб нет. Порядок выбирается в таблице выше.</p>}
      {list.map((s) => <OfferRules key={`${s.id}:${JSON.stringify(s.offers)}`} s={s} onSaved={onSaved} />)}
    </div>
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
              <tbody>{d?.services.map((s) => <ServiceRow key={`${s.id}:${s.deliveryMode}:${JSON.stringify(s.escalation)}`} s={s} offers={!!d.offers} onSaved={saved} />)}</tbody>
            </table>
            {d && <AddService onSaved={saved} />}
          </div>
          {d?.offers && <OffersBox services={d.services} onSaved={saved} />}
          <div className="box">
            <h1 className="h">Виды работ и сроки</h1>
            <p className="hint">Срок считается от поступления обращения. Изменение действует на новые заявки. «Кому подходит» и сложность нужны, чтобы предлагать заявки исполнителям: сложная работа весит в загрузке как три простых.</p>
            <table>
              <thead><tr><th>Вид работ</th><th style={{ width: 130 }}>Срок</th><th>Служба</th><th>Кому подходит</th><th style={{ width: 130 }}>Сложность</th><th style={{ width: 140 }} /></tr></thead>
              <tbody>{d?.workTypes.map((w) => <TypeRow key={`${w.id}:${w.dueMinutes}:${w.serviceId}:${String(w.overHouse)}:${w.specialties.join()}:${String(w.universal)}:${w.complexity}`} w={w} services={d.services} specialties={d.specialties} onSaved={saved} />)}</tbody>
            </table>
            {d && <AddWorkType services={d.services} onSaved={saved} />}
          </div>
        </div>
      </div>
      <Toast t={toast} onOpen={() => undefined} />
    </div>
  );
}
