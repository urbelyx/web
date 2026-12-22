import { api } from '../../api/client';
import type { Person } from '../../api/types';
import { useRun } from '../tasks/actions/useRun';

const hm = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

async function unlock(personId: string) {
  const r = await api.DELETE('/people/{personId}/lock', { params: { path: { personId } } });
  if (r.error !== undefined) throw r.error;
}

/** Вход закрыт после неверных паролей — снять, не дожидаясь срока. Показываем, только пока закрыт. */
export function Unlock({ p, now, onSaved }: { p: Person; now: number; onSaved: (text: string) => void }) {
  const r = useRun();
  if (!p.lockedUntil || Date.parse(p.lockedUntil) <= now) return null;
  return (
    <div className="note locked" role="status">
      <span>Вход закрыт до {hm(p.lockedUntil)}: много неверных паролей подряд. Если это сам сотрудник ошибся, откройте вход сейчас.</span>
      {r.error && <span className="t-late">{r.error}</span>}
      <button className="btn sm" disabled={r.busy} onClick={() => void r.run(() => unlock(p.id), () => onSaved(`Вход открыт: ${p.name}`))}>Открыть вход</button>
    </div>
  );
}
