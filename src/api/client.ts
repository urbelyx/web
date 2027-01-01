import createClient, { type Middleware } from 'openapi-fetch';
import type { paths } from './schema';
import { send } from './send';
import { loadSession, saveSession } from './session';

// Все запросы идут на тот же адрес, что и панель: /api/* передаётся ядру.
// Нет ответа ядра — запрос кончается ошибкой, а не пустым «успехом» (send.ts).
export const api = createClient<paths>({ baseUrl: '/api', fetch: send });

let onSignedOut: () => void = () => {};
export function whenSignedOut(fn: () => void): void {
  onSignedOut = fn;
}
// Ядро требует подключить второй шаг (обязательность включили, пока человек был в панели).
let onSetupNeeded: () => void = () => {};
export function whenSecondFactorNeeded(fn: () => void): void {
  onSetupNeeded = fn;
}

const auth: Middleware = {
  onRequest({ request }) {
    const s = loadSession();
    if (s) request.headers.set('Authorization', `Bearer ${s.token}`);
    return request;
  },
  async onResponse({ response, request }) {
    if (response.status === 403) {
      const body = await response.clone().json().catch(() => null) as { code?: string } | null;
      // Вход без подтверждения на телефоне больше не действует (включили обязательность) — войти заново.
      if (body?.code === 'second_factor_required') {
        saveSession(null);
        onSignedOut();
      }
      if (body?.code === 'second_factor_setup_required') {
        const s = loadSession();
        if (s) saveSession({ ...s, mustSetUpSecondFactor: true });
        onSetupNeeded();
      }
    }
    if (response.status === 401 && !request.url.endsWith('/auth/login')) {
      saveSession(null);
      onSignedOut();
    }
    return response;
  },
};
api.use(auth);
