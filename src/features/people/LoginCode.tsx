import { useState } from 'react';
import QRCode from 'qrcode';
import { api } from '../../api/client';
import type { Person } from '../../api/types';
import { brand } from '../../ui/brand';
import { useRun } from '../tasks/actions/useRun';

const hm = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

// Работник без пароля: мастер выдаёт код, работник вводит его в приложении (или наводит камеру на QR).
// Код — 8 цифр, 10 минут, один раз; новый код отменяет прежний. Только для роли «Работник».
export function LoginCode({ p }: { p: Person }) {
  const [shown, setShown] = useState<{ code: string; until: string; qr: string } | null>(null);
  const r = useRun();
  const issue = () => r.run(async () => {
    const res = await api.POST('/people/{personId}/login-code', { params: { path: { personId: p.id } } });
    if (res.error || !res.data) throw res.error;
    const svg = await QRCode.toString(res.data.qr, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
    setShown({ code: res.data.code, until: res.data.expiresAt, qr: svg });
  }, () => undefined);
  return (
    <div className="lcode">
      {!shown ? <>
        <p className="dim small">Работнику не нужно запоминать пароль: выдайте код, он введёт его в приложении «{brand}» на телефоне.</p>
        <button className="btn main" disabled={r.busy} onClick={() => void issue()}>Выдать код входа</button>
      </> : <>
        <p>Пусть {p.name} откроет приложение «{brand}», нажмёт «Войти по коду» и наведёт камеру на квадрат или введёт цифры:</p>
        <div className="qr">
          <img alt="QR-код входа" src={`data:image/svg+xml;utf8,${encodeURIComponent(shown.qr)}`} width={168} height={168} />
          <div><b className="big" aria-label="Код входа">{shown.code.slice(0, 4)} {shown.code.slice(4)}</b>
            <span className="dim small">Действует до {hm(shown.until)}, один раз.</span></div>
        </div>
        <button className="btn sm" disabled={r.busy} onClick={() => void issue()}>Выдать новый код</button>
      </>}
      {r.error && <div className="note" role="alert">{r.error}</div>}
    </div>
  );
}
