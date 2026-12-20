import createClient, { type Middleware } from 'openapi-fetch';
import type { paths } from './schema';
import { loadSession, saveSession } from './session';

// Все запросы идут на тот же адрес, что и панель: /api/* передаётся ядру.
export const api = createClient<paths>({ baseUrl: '/api' });

let onSignedOut: () => void = () => {};
export function whenSignedOut(fn: () => void): void {
  onSignedOut = fn;
}

const auth: Middleware = {
  onRequest({ request }) {
    const s = loadSession();
    if (s) request.headers.set('Authorization', `Bearer ${s.token}`);
    return request;
  },
  onResponse({ response, request }) {
    if (response.status === 401 && !request.url.endsWith('/auth/login')) {
      saveSession(null);
      onSignedOut();
    }
    return response;
  },
};
api.use(auth);
