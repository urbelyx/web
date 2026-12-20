import { useState, type FormEvent } from 'react';
import { api } from '../../api/client';
import { errorText } from '../../api/errors';
import { codeOf, isCode } from '../../api/secondFactor';
import { saveSession, type Stored } from '../../api/session';
import { AppDownload } from '../../ui/AppDownload';
import { Logo } from '../../ui/icons';

export function Login({ onDone }: { onDone: (s: Stored) => void }) {
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  // Второй шаг: ядро ответило second_factor_required — спрашиваем код и повторяем вход с ним.
  const [step2, setStep2] = useState(false);
  const [code, setCode] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (step2 && !isCode(code)) return setMsg('Введите шесть цифр из приложения.');
    setBusy(true);
    setMsg('');
    try {
      const r = await api.POST('/auth/login', { body: { login: login.trim(), password, client: 'web', ...(step2 && { code }) } });
      if (r.error || !r.data) throw r.error;
      saveSession(r.data);
      onDone(r.data);
    } catch (err) {
      if (codeOf(err) === 'second_factor_required') { setStep2(true); setCode(''); return; }
      if (codeOf(err) === 'invalid_code') setCode('');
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
        {!step2 ? <>
          <label>Логин<input autoComplete="username" value={login} onChange={(e) => setLogin(e.target.value)} required autoFocus /></label>
          <label>Пароль<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        </> : <>
          <p>Откройте на телефоне приложение с кодами (то, что настраивали для Urbelyx) и введите 6 цифр, которые оно сейчас показывает.</p>
          <label>Код из приложения<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} autoFocus
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></label>
        </>}
        <button className="btn main" disabled={busy}>{busy ? 'Входим…' : 'Войти'}</button>
        {step2 && <button type="button" className="lnk" onClick={() => { setStep2(false); setPassword(''); setMsg(''); }}>Войти под другим логином</button>}
      </form>
      <AppDownload />
    </div>
  );
}
