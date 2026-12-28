import { useCallback, useState, type FormEvent } from 'react';
import { api } from '../../api/client';
import { errorText } from '../../api/errors';
import { saveSession, type Stored } from '../../api/session';
import { AppDownload } from '../../ui/AppDownload';
import { Logo } from '../../ui/icons';
import { Confirm, type Challenge } from './Confirm';

const isChallenge = (x: unknown): x is Challenge => !!x && typeof x === 'object' && 'challenge' in x;

// Вход: логин и пароль. Если для должности нужно подтверждение, ядро отвечает 202 — подтверждаем на телефоне.
// ended — прежний вход закончился сам: человек должен понять, почему видит эту страницу и что пока пропускает.
export function Login({ ended, onDone }: { ended: boolean; onDone: (s: Stored) => void }) {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [ch, setCh] = useState<Challenge | null>(null);
  const finish = (s: Stored) => { saveSession(s); onDone(s); };
  const back = useCallback((m: string) => { setCh(null); setPassword(''); setMsg(m); }, []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    try {
      const r = await api.POST('/auth/login', { body: { login: login.trim(), password, client: 'web' } });
      if (r.error || !r.data) throw r.error;
      if (isChallenge(r.data)) setCh(r.data);
      else finish(r.data);
    } catch (err) {
      setMsg(errorText(err, 'Неверный логин или пароль.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login">
      <form onSubmit={submit}>
        <div className="logo"><Logo on="light" /></div>
        {ch ? <Confirm c={ch} onDone={finish} onBack={back} /> : <>
          <h1>Вход в панель</h1>
          {(msg || ended) && <div className="msg" role="alert">{msg || 'Вход закончился. Пока вы не войдёте снова, сигналы об авариях сюда не приходят.'}</div>}
          <label>Логин<input autoComplete="username" value={login} onChange={(e) => setLogin(e.target.value)} required autoFocus /></label>
          <label>Пароль<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
          <button className="btn main" disabled={busy}>{busy ? 'Входим…' : 'Войти'}</button>
        </>}
      </form>
      <AppDownload />
    </div>
  );
}
