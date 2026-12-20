import { api } from './client';
import type { components } from './schema.d';

// Второй шаг входа: код из приложения-аутентификатора (договор 0.14.0).
export type Role2 = components['schemas']['SecondFactorRoles'][number];

function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}
async function done(r: Promise<{ error?: unknown }>): Promise<void> {
  const res = await r;
  if (res.error !== undefined) throw res.error;
}

export const secondFactor = {
  state: async () => take(await api.GET('/auth/second-factor')),
  setup: async () => take(await api.POST('/auth/second-factor/setup')),
  confirm: (code: string) => done(api.POST('/auth/second-factor/confirm', { body: { code } })),
  disable: (code: string) => done(api.DELETE('/auth/second-factor', { body: { code } })),
  reset: (personId: string) => done(api.DELETE('/people/{personId}/second-factor', { params: { path: { personId } } })),
};

export const isCode = (c: string) => /^\d{6}$/.test(c);
export const codeOf = (e: unknown) => (e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : '');
