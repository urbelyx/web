// Ключ входа хранится в браузере до выхода или конца срока (12 ч для панели).
// Политика безопасности (CSP) задаётся заголовком на сервере панели (deploy/Caddyfile).
// Чужих скриптов на странице нет (CSP запрещает), поэтому localStorage приемлем.
const KEY = 'urbelyx.session';

export interface Stored {
  token: string;
  expiresAt: string;
  mustChangePassword: boolean;
  /** Для роли обязателен второй шаг, а он не подключён: до подключения ядро пускает только туда. */
  mustSetUpSecondFactor?: boolean;
}

export function loadSession(): Stored | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Stored;
    if (!s.token || Date.parse(s.expiresAt) <= Date.now()) {
      localStorage.removeItem(KEY);
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

export function saveSession(s: Stored | null): void {
  if (s) localStorage.setItem(KEY, JSON.stringify(s));
  else localStorage.removeItem(KEY);
}
