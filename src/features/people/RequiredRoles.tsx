import { useState } from 'react';
import { secondFactor, type Role2 } from '../../api/secondFactor';
import { stek } from '../../api/stek';
import { useLoad } from '../../app/useLoad';
import { useRun } from '../tasks/actions/useRun';
import { ROLE } from './roles';

const ALL: Role2[] = ['dispatcher', 'chief', 'master', 'director', 'admin', 'worker'];

function Edit({ saved, onSaved }: { saved: Role2[]; onSaved: () => void }) {
  const [roles, setRoles] = useState(saved);
  const r = useRun();
  const flip = (k: Role2) => setRoles(roles.includes(k) ? roles.filter((x) => x !== k) : [...roles, k]);
  const dirty = [...roles].sort().join() !== [...saved].sort().join();
  return (
    <>
      <div className="chks">{ALL.map((k) => <label key={k}><input type="checkbox" checked={roles.includes(k)} onChange={() => flip(k)} /> {ROLE[k] ?? k}</label>)}</div>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      {dirty && <div className="row"><button className="btn main sm" disabled={r.busy} onClick={() => void r.run(() => stek.setSettings({ secondFactorRoles: roles }), onSaved)}>Сохранить</button></div>}
    </>
  );
}

// Администратор: для каких ролей второй шаг входа обязателен. Сам свой второй шаг подключите заранее —
// после сохранения панель потребует его у всех с этими ролями при следующем запросе.
export function RequiredRoles() {
  const data = useLoad(stek.settings);
  const mine = useLoad(secondFactor.state);
  const saved = (data.data?.secondFactorRoles ?? []) as Role2[];
  return (
    <div className="box pad">
      <h2>Второй шаг входа обязателен для</h2>
      <p className="dim small">Отмеченным при входе нужен код из приложения на телефоне. Кто ещё не подключил, при следующем входе подключит.</p>
      {mine.data && !mine.data.enabled && <p className="gap small">Сначала подключите второй шаг себе (Профиль), иначе после сохранения панель сразу попросит его подключить.</p>}
      {data.data && <Edit key={saved.join()} saved={saved} onSaved={() => void data.reload()} />}
    </div>
  );
}
