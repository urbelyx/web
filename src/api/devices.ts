import { api } from './client';
import type { components } from './schema.d';

// Телефоны сотрудников (договор 0.16.0): новый телефон с приложением ждёт подтверждения начальника или администратора.
export type DeviceInfo = components['schemas']['DeviceInfo'];

async function done(r: Promise<{ error?: unknown }>): Promise<void> {
  const res = await r;
  if (res.error !== undefined) throw res.error;
}

export const devices = {
  pending: async () => {
    const r = await api.GET('/people/devices', { params: { query: { state: 'pending' } } });
    if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
    return r.data.items;
  },
  of: async (personId: string) => {
    const r = await api.GET('/people/{personId}/devices', { params: { path: { personId } } });
    if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
    return r.data.items;
  },
  approve: (personId: string, deviceId: string) => done(api.POST('/people/{personId}/devices/{deviceId}/approve', { params: { path: { personId, deviceId } } })),
  remove: (personId: string, deviceId: string) => done(api.DELETE('/people/{personId}/devices/{deviceId}', { params: { path: { personId, deviceId } } })),
};
