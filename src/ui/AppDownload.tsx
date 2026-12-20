import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

// Сайт, где сотрудники скачивают приложение Urbelyx для Android (тот же, что в старой панели).
export const APP_URL = 'https://edge.sky-guide.ru/';

function useQr(text: string): string {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let live = true;
    void QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }).then((s) => { if (live) setSvg(s); });
    return () => { live = false; };
  }, [text]);
  return svg;
}

// Квадрат с кодом и ссылка: навести камеру телефона — откроется страница скачивания.
export function AppDownload() {
  const svg = useQr(APP_URL);
  const [copied, setCopied] = useState('');
  const copy = async () => {
    try { await navigator.clipboard.writeText(APP_URL); setCopied('Ссылка скопирована'); } catch { setCopied(`Не удалось скопировать. Адрес: ${APP_URL}`); }
  };
  return (
    <div className="appdl">
      {svg ? <img alt="QR-код страницы скачивания приложения Urbelyx" src={`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`} width={112} height={112} /> : <span className="qr0" />}
      <div>
        <b>Приложение Urbelyx для телефона</b>
        <span>Наведите камеру телефона на квадрат или откройте ссылку на телефоне. Скачивайте приложение только отсюда.</span>
        <a href={APP_URL} target="_blank" rel="noreferrer">{APP_URL.replace(/^https:\/\/|\/$/g, '')}</a>
        <button type="button" className="lnk" onClick={() => void copy()}>Скопировать ссылку</button>
        {copied && <small aria-live="polite">{copied}</small>}
      </div>
    </div>
  );
}
