import { api } from './client';
import type { components } from './schema.d';

// Входы (договор 0.13.0): свои — в профиле, чужие — в карточке сотрудника (people.manage).
export type SessionInfo = components['schemas']['SessionInfo'];
export type LoginEvent = components['schemas']['LoginEvent'];

function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}
async function done(r: Promise<{ error?: unknown }>): Promise<void> {
  const res = await r;
  if (res.error !== undefined) throw res.error;
}

export const sessions = {
  mine: async () => take(await api.GET('/me/sessions')).items,
  endMine: (sessionId: string) => done(api.DELETE('/me/sessions/{sessionId}', { params: { path: { sessionId } } })),
  of: async (personId: string) => take(await api.GET('/people/{personId}/sessions', { params: { path: { personId } } })).items,
  end: (personId: string, sessionId: string) => done(api.DELETE('/people/{personId}/sessions/{sessionId}', { params: { path: { personId, sessionId } } })),
  endAll: (personId: string) => done(api.DELETE('/people/{personId}/sessions', { params: { path: { personId } } })),
  logins: async (personId: string) => take(await api.GET('/people/{personId}/logins', { params: { path: { personId } } })).items,
};
