import { useState, type FormEvent } from 'react';
import { api } from '../../api/client';
import { errorText } from '../../api/errors';
import { saveSession, type Stored } from '../../api/session';
import { Logo } from '../../ui/icons';

export function Login({ onDone }: { onDone: (s: Stored) => void }) {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      const r = await api.POST('/auth/login', { body: { login: login.trim(), password, client: 'web' } });
      if (r.error || !r.data) throw r.error;
      saveSession(r.data);
      onDone(r.data);
    } catch (err) {
      setMsg(errorText(err, 'Неверный логин или пароль.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login">
      <form onSubmit={submit}>
        <div className="logo"><Logo />Urbelyx</div>
        <h1>Вход в панель</h1>
        {msg && <div className="msg" role="alert">{msg}</div>}
        <label>Логин<input autoComplete="username" value={login} onChange={(e) => setLogin(e.target.value)} required autoFocus /></label>
        <label>Пароль<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        <button className="btn main" disabled={busy}>{busy ? 'Входим…' : 'Войти'}</button>
      </form>
    </div>
  );
}
