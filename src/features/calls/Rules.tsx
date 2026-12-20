import { useState } from 'react';
import { stek, type OrgSettings } from '../../api/stek';
import { useRun } from '../tasks/actions/useRun';

const int = (s: string) => Math.round(Number(s));

// Уходят только изменённые поля: правка другого сотрудника в соседнем поле не затирается.
// «Правила»: как программа принимает звонки СТЭК. Значения проверяет ядро (2–100 звонков, 5–1440 минут).
export function Rules({ saved, onSaved }: { saved: OrgSettings; onSaved: (t: string) => void }) {
  const [honor, setHonor] = useState(saved.honorDispatcherClosed);
  const [n, setN] = useState(String(saved.emergencyThreshold));
  const [win, setWin] = useState(String(saved.emergencyWindowMinutes));
  const r = useRun();
  const okN = int(n) >= 2 && int(n) <= 100;
  const okWin = int(win) >= 5 && int(win) <= 1440;
  const dirty = honor !== saved.honorDispatcherClosed || int(n) !== saved.emergencyThreshold || int(win) !== saved.emergencyWindowMinutes;
  const save = () => r.run(() => stek.setSettings({
    ...(honor !== saved.honorDispatcherClosed && { honorDispatcherClosed: honor }),
    ...(int(n) !== saved.emergencyThreshold && { emergencyThreshold: int(n) }),
    ...(int(win) !== saved.emergencyWindowMinutes && { emergencyWindowMinutes: int(win) }),
  }),
    () => onSaved('Правила сохранены. Действуют для новых звонков'));
  return (
    <div className="box pad">
      <h2>«Закрыто диспетчером» в СТЭК</h2>
      <label className="chk big"><input type="checkbox" checked={honor} onChange={(e) => setHonor(e.target.checked)} /> Создавать такие заявки сразу закрытыми</label>
      <p className="dim small">Операторы ставят эту отметку и тогда, когда устно передали вызов аварийной или электрикам. Поэтому по умолчанию галочка снята: заявка открыта для службы, которой передали.</p>
      <h2 className="gap">Возможная авария</h2>
      <div className="form inline">
        <label>Обращений по одному дому<input className="n" inputMode="numeric" value={n} onChange={(e) => setN(e.target.value)} /></label>
        <label>За, минут<input className="n" inputMode="numeric" value={win} onChange={(e) => setWin(e.target.value)} /></label>
      </div>
      <p className="dim small">Столько обращений по дому за это время — заявки собираются в группу «возможная авария» и поднимаются не ниже начальника участка. Обращения не склеиваются.</p>
      {!okN && <p className="t-late">Обращений: от 2 до 100.</p>}
      {!okWin && <p className="t-late">Минут: от 5 до 1440 (сутки).</p>}
      {r.error && <p className="t-late" role="alert">{r.error}</p>}
      {dirty && okN && okWin && (
        <div className="savebar">
          <button className="btn" disabled={r.busy} onClick={() => { setHonor(saved.honorDispatcherClosed); setN(String(saved.emergencyThreshold)); setWin(String(saved.emergencyWindowMinutes)); }}>Отменить изменения</button>
          <button className="btn main" disabled={r.busy} onClick={() => void save()}>Сохранить</button>
        </div>
      )}
    </div>
  );
}
