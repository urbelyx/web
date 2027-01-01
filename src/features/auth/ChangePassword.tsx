import { useState, type FormEvent } from 'react';
import { api } from '../../api/client';
import { errorText } from '../../api/errors';
import { saveSession, type Stored } from '../../api/session';
import { Logo } from '../../ui/icons';

// Временный пароль: до смены ядро пускает только сюда.
export function ChangePassword({ session, onDone }: { session: Stored; onDone: (s: Stored) => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [msg, setMsg] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (next !== again) return setMsg('Новый пароль и повтор не совпадают.');
    if (next.length < 8) return setMsg('Новый пароль — не короче 8 знаков.');
    const r = await api.POST('/auth/password', { body: { currentPassword: current, newPassword: next } }).catch((err: unknown) => ({ error: err }));
    if (r.error) return setMsg(errorText(r.error, 'Текущий пароль неверный.'));
    const s = { ...session, mustChangePassword: false };
    saveSession(s);
    onDone(s);
  }
  return (
    <div className="login">
      <form onSubmit={submit}>
        <div className="logo"><Logo on="light" /></div>
        <h1>Задайте свой пароль</h1>
        <p>Пароль, который вам выдали, временный. Придумайте свой, не короче 8 знаков.</p>
        {msg && <div className="msg" role="alert">{msg}</div>}
        <label>Временный пароль<input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required /></label>
        <label>Новый пароль<input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required /></label>
        <label>Ещё раз<input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} required /></label>
        <button className="btn main">Сохранить и войти</button>
      </form>
    </div>
  );
}
