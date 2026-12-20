import { useState } from 'react';
import { CONNECTOR, stek, unchanged, type RouteCode } from '../../api/stek';
import type { Service } from '../../api/types';
import { useRun } from '../tasks/actions/useRun';
import { Foot } from './Topics';

// «Адресаты»: кому передал оператор СТЭК → служба. «Важнее участка» — явная передача Аварийной или Электрослужбе
// выигрывает у ЖЭУ дома; обычная передача действует, только если у дома нет участка.
export function RouteCodes({ saved, services, onSaved }: { saved: RouteCode[]; services: Service[]; onSaved: (t: string) => void }) {
  const [items, setItems] = useState(saved);
  const [code, setCode] = useState('');
  const r = useRun();
  const dirty = JSON.stringify(items) !== JSON.stringify(saved);
  const patch = (i: number, p: Partial<RouteCode>) => setItems(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const fresh = code.trim();
  const can = fresh && !items.some((x) => x.routedTo.toLowerCase() === fresh.toLowerCase());
  const add = () => { setItems([...items, { connector: CONNECTOR, routedTo: fresh, serviceId: '', priority: false }]); setCode(''); };
  const save = () => r.run(async () => { await unchanged(stek.routes, saved); await stek.setRoutes(items.filter((x) => x.serviceId)); }, () => onSaved('Адресаты сохранены. Действуют для новых звонков'));
  const usable = services.filter((s) => !s.isDefault);
  return (
    <div className="box">
      <h1 className="h">Кому передал оператор СТЭК<span className="dim"> · {items.length}</span></h1>
      <p className="hint">Служба заявки: сначала передача с галочкой «важнее участка», потом ЖЭУ дома, потом обычная передача, иначе диспетчер.</p>
      <table>
        <thead><tr><th>Адресат в СТЭК</th><th style={{ width: 260 }}>Служба</th><th style={{ width: 190 }}>Важнее участка дома</th><th style={{ width: 120 }} /></tr></thead>
        <tbody>
          {items.map((x, i) => (
            <tr key={`${x.connector}:${x.routedTo}`}>
              <td><b>{x.routedTo}</b>{!x.serviceId && <small className="t-late">выберите службу, иначе строка не сохранится</small>}</td>
              <td>
                <select aria-label={`Служба для адресата ${x.routedTo}`} value={x.serviceId} onChange={(e) => patch(i, { serviceId: e.target.value })}>
                  <option value="">— выберите службу —</option>
                  {usable.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                </select>
              </td>
              <td><label className="chk"><input type="checkbox" checked={!!x.priority} onChange={(e) => patch(i, { priority: e.target.checked })} /> да</label></td>
              <td><button className="lnk" onClick={() => setItems(items.filter((_, j) => j !== i))}>Убрать</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="addrow">
        <input aria-label="Новый адресат, как он записан в СТЭК" placeholder="Новый адресат, как в СТЭК" maxLength={64} value={code} onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && can) add(); }} />
        <button className="btn sm" disabled={!can} onClick={add}>Добавить</button>
      </div>
      <Foot dirty={dirty} busy={r.busy} error={r.error} onSave={() => void save()} onReset={() => setItems(saved)} />
    </div>
  );
}
