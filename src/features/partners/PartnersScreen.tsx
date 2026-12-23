import { useState } from 'react';
import { admin } from '../../api/admin';
import { errorText } from '../../api/errors';
import { partners, type Partner } from '../../api/partners';
import { useLoad } from '../../app/useLoad';
import { Toast, useToast } from '../../ui/Toast';
import { useRun } from '../tasks/actions/useRun';
import { Agreements } from './Agreements';
import { PartnerForm } from './PartnerForm';

const KIND: Record<Partner['kinds'][number], string> = { house_service: 'обслуживает дома', contractor: 'подрядчик' };

async function loadAll() {
  const [list, agreements, services, workTypes] = await Promise.all([partners.list(true), partners.agreements(), admin.services(), admin.workTypes()]);
  return { list, agreements, services: services.filter((s) => !s.isDefault), workTypes: workTypes.filter((w) => !w.notification) };
}

function Contact({ p }: { p: Partner }) {
  if (!p.phone) return <span className="gap">не заполнен</span>;
  return <>{p.phone}{p.hours && <small>{p.hours}</small>}<small className={p.contactCheckedAt ? '' : 'need'}>{p.contactCheckedAt ? `проверен ${new Date(p.contactCheckedAt).toLocaleDateString('ru-RU')}` : 'не проверен, жителям не даётся'}</small></>;
}

function Row({ p, onSaved }: { p: Partner; onSaved: (t: string) => void }) {
  const [edit, setEdit] = useState(false);
  const r = useRun();
  if (edit) return <tr><td colSpan={4}><PartnerForm p={p} onBack={() => setEdit(false)} onSaved={(t) => { setEdit(false); onSaved(t); }} /></td></tr>;
  const move = () => r.run(() => partners.update(p.id, { active: !p.active }), () => onSaved(p.active ? `В архиве: ${p.title}` : `Возвращена: ${p.title}`));
  return (
    <tr className={p.active ? '' : 'off'}>
      <td><b>{p.title}</b><small>{p.active ? p.kinds.map((k) => KIND[k]).join(', ') : 'в архиве'}</small>{p.note && <small>{p.note}</small>}{r.error && <small className="t-late">{r.error}</small>}</td>
      <td><Contact p={p} /></td>
      <td>{p.sections.length ? p.sections.join(', ') : <span className="dim">не указаны</span>}</td>
      <td className="ops" style={{ width: 190 }}><button className="btn sm" onClick={() => setEdit(true)}>Изменить</button> <button className="lnk" disabled={r.busy} onClick={() => void move()}>{p.active ? 'В архив' : 'Вернуть'}</button></td>
    </tr>
  );
}

// «Организации»: другие обслуживающие организации и подрядчики, отдельно — кто на каких домах работает.
export function PartnersScreen() {
  const data = useLoad(loadAll);
  const toast = useToast();
  const [add, setAdd] = useState(false);
  const saved = (t: string) => { toast.say(t); void data.reload(); };
  const d = data.data;
  return (
    <div className="body">
      <div className="content">
        <div className="mainc wide">
          {data.error != null && <div className="err" role="alert"><span>{errorText(data.error)}</span><button className="lnk" onClick={() => void data.reload()}>Повторить</button></div>}
          <div className="box">
            <h1 className="h">Организации</h1>
            <p className="hint">Кто управляет чужими домами и с кем работаем по подряду. Телефон даётся жителям только после отметки «проверен».</p>
            <table>
              <thead><tr><th>Организация</th><th>Телефон для жителей</th><th>Разделы СТЭК с её домами</th><th style={{ width: 190 }} /></tr></thead>
              <tbody>
                {!d ? <tr><td colSpan={4}><div className="empty">{data.error == null && 'Загрузка…'}</div></td></tr>
                  : d.list.length ? d.list.map((p) => <Row key={p.id} p={p} onSaved={saved} />)
                    : <tr><td colSpan={4}><div className="empty"><b>Организаций нет</b>Добавьте первую.</div></td></tr>}
              </tbody>
            </table>
            {d && (add ? <div className="formbox"><PartnerForm onBack={() => setAdd(false)} onSaved={(t) => { setAdd(false); saved(t); }} /></div>
              : <div className="addrow"><button className="btn sm" onClick={() => setAdd(true)}>Добавить организацию</button></div>)}
          </div>
          {d && <Agreements items={d.agreements} list={d.list.filter((p) => p.active)} services={d.services} workTypes={d.workTypes} onSaved={saved} />}
        </div>
      </div>
      <Toast t={toast} onOpen={() => undefined} />
    </div>
  );
}
