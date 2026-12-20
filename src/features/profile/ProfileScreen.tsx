import { useState, type FormEvent } from 'react';
import { api } from '../../api/client';
import { errorText } from '../../api/errors';
import type { Me } from '../../api/types';
import { sessions } from '../../api/sessions';
import { ROLE } from '../people/roles';
import { SessionList } from '../sessions/Sessions';
import { SecondFactorBox } from './SecondFactorBox';
import { AppDownload } from '../../ui/AppDownload';

// Профиль: кто я, мои службы, смена своего пароля. Пароль меняет только сам человек.
export function ProfileScreen({ me }: { me: Me }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (next !== again) return setMsg({ ok: false, text: 'Новый пароль и повтор не совпадают.' });
    if (next.length < 8) return setMsg({ ok: false, text: 'Новый пароль — не короче 8 знаков.' });
    setBusy(true);
    const r = await api.POST('/auth/password', { body: { currentPassword: current, newPassword: next } }).catch((err: unknown) => ({ error: err }));
    setBusy(false);
    if (r.error) return setMsg({ ok: false, text: errorText(r.error, 'Текущий пароль неверный.') });
    setCurrent(''); setNext(''); setAgain('');
    setMsg({ ok: true, text: 'Пароль изменён.' });
  }
  return (
    <div className="body">
      <div className="content">
        <div className="mainc wide">
          <div className="box pad">
            <h2>{me.name}</h2>
            <p className="dim">{me.roles.map((r) => ROLE[r] ?? r).join(', ')}{me.memberships?.length ? ` · ${me.memberships.map((m) => m.serviceName).join(', ')}` : ''}</p>
          </div>
          <div className="box pad"><AppDownload /></div>
          <form className="box pad form narrowf" onSubmit={(e) => void submit(e)}>
            <h2>Сменить пароль</h2>
            {msg && <div className={msg.ok ? 'okmsg' : 'note'} role={msg.ok ? 'status' : 'alert'}>{msg.text}</div>}
            <label>Текущий пароль<input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required /></label>
            <label>Новый пароль, не короче 8 знаков<input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required /></label>
            <label>Ещё раз<input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} required /></label>
            <button className="btn main" disabled={busy}>Сменить пароль</button>
          </form>
          <SecondFactorBox />
          <div className="box pad">
            <h2>Где вы вошли</h2>
            <p className="dim small">Видите вход, который делали не вы? Нажмите «Выйти там» и смените пароль.</p>
            <SessionList load={sessions.mine} end={sessions.endMine} />
          </div>
        </div>
      </div>
    </div>
  );
}
