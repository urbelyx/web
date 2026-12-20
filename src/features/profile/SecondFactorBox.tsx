import { useState } from 'react';
import { errorText } from '../../api/errors';
import { isCode, secondFactor } from '../../api/secondFactor';
import { useLoad } from '../../app/useLoad';
import { SetupSecondFactor } from '../auth/SetupSecondFactor';

// Профиль: второй шаг входа. Отключить можно, только если для должности он не обязателен, и только с кодом.
export function SecondFactorBox() {
  const st = useLoad(secondFactor.state);
  const [adding, setAdding] = useState(false);
  const [off, setOff] = useState(false);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const s = st.data;
  async function disable() {
    setBusy(true); setMsg('');
    try { await secondFactor.disable(code); setOff(false); setCode(''); await st.reload(); } catch (e) { setMsg(errorText(e)); } finally { setBusy(false); }
  }
  return (
    <div className="box pad">
      <h2>Код с телефона при входе</h2>
      {st.error != null && <div className="note" role="alert">{errorText(st.error)}</div>}
      {s && !s.enabled && !adding && <>
        <p className="dim small">{s.required ? 'Для вашей должности обязателен.' : 'По желанию.'} Кроме пароля при входе панель спросит код с вашего телефона. Даже узнав пароль, чужой не войдёт.</p>
        <button className="btn main sm" onClick={() => setAdding(true)}>Настроить</button>
      </>}
      {s && !s.enabled && adding && <SetupSecondFactor onDone={() => { setAdding(false); void st.reload(); }} onCancel={() => setAdding(false)} />}
      {s?.enabled && <>
        <p><span className="okmsg">Включён</span> <span className="dim small">При входе панель спрашивает код с телефона.</span></p>
        {s.required ? <p className="dim small">Для вашей должности обязателен, отключить нельзя. Сменили или потеряли телефон — скажите администратору, он сбросит код, и вы настроите его заново.</p>
          : !off ? <button className="btn sm" onClick={() => setOff(true)}>Отключить</button> : (
            <div className="form inline">
              <label>Код из приложения<input inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></label>
              <button className="btn warn" disabled={!isCode(code) || busy} onClick={() => void disable()}>Отключить</button>
              <button className="btn" onClick={() => { setOff(false); setMsg(''); }}>Отмена</button>
            </div>)}
      </>}
      {msg && <div className="note" role="alert">{msg}</div>}
    </div>
  );
}
