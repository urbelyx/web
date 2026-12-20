import { useState } from 'react';
import { admin } from '../../api/admin';
import type { Person } from '../../api/types';
import { useRun } from '../tasks/actions/useRun';
import { tempPassword } from './roles';

// Логин и временный пароль. Пароль показываем один раз: его надо передать человеку, он сменит его при первом входе.
export function Login({ p, onSaved }: { p: Person; onSaved: (text: string) => void }) {
  const [login, setLogin] = useState('');
  const [shown, setShown] = useState<{ login: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const r = useRun();
  const ok = /^[a-z0-9._-]{3,100}$/.test(login);
  if (shown) {
    const text = `Логин: ${shown.login}\nВременный пароль: ${shown.password}`;
    return (
      <div className="pass" role="status">
        <b>Передайте сотруднику</b>
        <pre>{text}</pre>
        <div className="dim">Пароль показан один раз. При первом входе программа попросит придумать свой.</div>
        <div className="row">
          <button className="btn sm" onClick={() => void navigator.clipboard?.writeText(text).then(() => setCopied(true))}>{copied ? 'Скопировано' : 'Скопировать'}</button>
          <button className="btn sm" onClick={() => setShown(null)}>Готово</button>
        </div>
      </div>
    );
  }
  const go = () => {
    const password = tempPassword();
    return r.run(() => admin.setLogin(p.id, login, password), () => { setShown({ login, password }); onSaved(p.hasLogin ? 'Пароль сброшен' : 'Вход выдан'); });
  };
  return (
    <div className="form">
      <b>{p.hasLogin ? 'Вход есть. Новый временный пароль' : 'Вход в программу'}</b>
      <label>Логин (латиница, цифры, точка)<input value={login} autoComplete="off" spellCheck={false} onChange={(e) => setLogin(e.target.value.toLowerCase())} placeholder="ivanov.a" /></label>
      {r.error && <div className="note" role="alert">{r.error}</div>}
      <button className="btn sm" disabled={!ok || r.busy} onClick={() => void go()}>{p.hasLogin ? 'Сбросить пароль' : 'Выдать вход'}</button>
    </div>
  );
}
