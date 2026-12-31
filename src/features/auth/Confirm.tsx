import { useEffect, useRef, useState } from 'react';
import { api } from '../../api/client';
import { errorText } from '../../api/errors';
import { codeOf } from '../../api/secondFactor';
import type { Stored } from '../../api/session';
import { brand } from '../../ui/brand';

export interface Challenge { challenge: string; number: string; expiresAt: string; methods: ('app' | 'code')[] }
const isSession = (x: unknown): x is Stored => !!x && typeof x === 'object' && 'token' in x;

// Сколько секунд осталось до конца ожидания; по нулю — onEnd.
function useCountdown(until: string, onEnd: () => void): number {
  const [left, setLeft] = useState(() => Math.max(0, Math.round((Date.parse(until) - Date.now()) / 1000)));
  const end = useRef(onEnd);
  useEffect(() => { end.current = onEnd; });
  useEffect(() => {
    const id = setInterval(() => {
      const s = Math.max(0, Math.round((Date.parse(until) - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) end.current();
    }, 1000);
    return () => clearInterval(id);
  }, [until]);
  return left;
}

// Подтверждение входа: число крупно, телефон спрашивает «Это вы? Нажмите 47». Панель спрашивает ядро раз в 2,5 секунды.
// Запасной путь — 6 цифр из приложения сотрудника (или из приложения кодов, если человек его настроил).
export function Confirm({ c, onDone, onBack }: { c: Challenge; onDone: (s: Stored) => void; onBack: (msg: string) => void }) {
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const finished = useRef(false);
  const left = useCountdown(c.expiresAt, () => { if (!finished.current) { finished.current = true; onBack('Время вышло. Войдите заново.'); } });
  async function ask(withCode?: string): Promise<void> {
    const r = await api.POST('/auth/login/confirm', { body: { challenge: c.challenge, ...(withCode && { code: withCode }) } });
    if (finished.current) return;
    if (r.error) {
      const k = codeOf(r.error);
      if (k === 'invalid_code') { setMsg(errorText(r.error)); setCode(''); return; }
      finished.current = true;
      onBack(errorText(r.error, 'Вход не подтверждён. Войдите заново.'));
      return;
    }
    if (isSession(r.data)) { finished.current = true; onDone(r.data); }
  }
  const askRef = useRef(ask);
  useEffect(() => { askRef.current = ask; });
  const byApp = c.methods.includes('app');
  useEffect(() => {
    if (!byApp) return;
    const id = setInterval(() => { void askRef.current().catch(() => undefined); }, 2500);
    return () => clearInterval(id);
  }, [byApp]);
  const send = async () => { setBusy(true); setMsg(''); await ask(code).catch((e: unknown) => setMsg(errorText(e))); setBusy(false); };
  return (
    <>
      {c.methods.includes('app') && <>
        <p className="big1">Подтвердите вход на телефоне</p>
        <p>Откройте приложение «{brand}». Там появится вопрос «Это вы входите в панель?». Нажмите число:</p>
        <div className="num" aria-label={`Число для подтверждения: ${c.number}`}>{c.number}</div>
        <p className="dim">Ждём ответа с телефона… осталось {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</p>
      </>}
      {c.methods.includes('code') && <>
        <label>{c.methods.includes('app') ? `Телефон без интернета? Введите 6 цифр из приложения «${brand}»` : 'Введите 6 цифр из приложения'}
          <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></label>
        <button type="button" className="btn main" disabled={code.length !== 6 || busy} onClick={() => void send()}>Войти с кодом</button>
      </>}
      {msg && <div className="msg" role="alert">{msg}</div>}
      <button type="button" className="lnk" onClick={() => { finished.current = true; onBack(''); }}>Отмена — войти заново</button>
    </>
  );
}
