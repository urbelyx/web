import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { errorText } from '../../api/errors';
import { isCode, secondFactor } from '../../api/secondFactor';

// Подключение: QR для приложения-аутентификатора (или секрет вручную), затем код из приложения.
// Секрет ядро показывает один раз; при повторном открытии выдаётся новый.
export function SetupSecondFactor({ onDone, onCancel }: { onDone: () => void; onCancel?: () => void }) {
  const [secret, setSecret] = useState<{ text: string; qr: string } | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    let live = true;
    secondFactor.setup()
      .then(async (s) => ({ text: s.secret, qr: await QRCode.toString(s.uri, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }) }))
      .then((x) => { if (live) setSecret(x); }, (e: unknown) => { if (live) setMsg(errorText(e)); });
    return () => { live = false; };
  }, []);
  async function confirm() {
    setBusy(true); setMsg('');
    try { await secondFactor.confirm(code); onDone(); } catch (e) { setMsg(errorText(e)); setCode(''); } finally { setBusy(false); }
  }
  return (
    <div className="twofa">
      <ol>
        <li>Установите на телефон приложение для кодов входа, например «Яндекс Ключ» (есть в магазине приложений).</li>
        <li>В нём нажмите «Добавить» и наведите камеру телефона на квадратный код ниже.</li>
        <li>Приложение покажет 6 цифр — введите их здесь и нажмите «Готово».</li>
      </ol>
      {secret ? (
        <div className="qr">
          <img alt="QR-код для приложения кодов входа" src={`data:image/svg+xml;utf8,${encodeURIComponent(secret.qr)}`} width={184} height={184} />
          <div><span className="dim small">Камера не наводится — введите в приложении эти буквы и цифры:</span>
            <code aria-label="Секрет для ручного ввода">{secret.text.replace(/(.{4})/g, '$1 ').trim()}</code></div>
        </div>
      ) : !msg && <p className="dim">Готовим код…</p>}
      <label>Код из приложения<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} onKeyDown={(e) => { if (e.key === 'Enter' && isCode(code)) void confirm(); }} /></label>
      {msg && <div className="msg note" role="alert">{msg}</div>}
      <div className="row">
        <button className="btn main" disabled={!isCode(code) || !secret || busy} onClick={() => void confirm()}>Готово</button>
        {onCancel && <button className="btn" onClick={onCancel}>Отмена</button>}
      </div>
    </div>
  );
}
