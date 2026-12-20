import { api } from './client';
import type { components } from './schema.d';

// Договор 0.17–0.24: «не на связи», специальности, передача заявок, проверка уведомлений, отвязка MAX.
export type Specialty = components['schemas']['Specialty'];
export type ReassignResult = components['schemas']['ReassignResult'];
export type Availability = components['schemas']['Availability'];

function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}
const path = (personId: string) => ({ params: { path: { personId } } });

export const staffWork = {
  specialties: async () => take(await api.GET('/people/specialties')).items,
  setAvailability: async (personId: string, availability: Availability) => { take(await api.PUT('/people/{personId}/availability', { ...path(personId), body: { availability } })); },
  setSpecialties: async (personId: string, specialties: string[]) => { take(await api.PUT('/people/{personId}/specialties', { ...path(personId), body: { specialties } })); },
  reassign: async (personId: string, targetId: string, key: string): Promise<ReassignResult> =>
    take(await api.POST('/people/{personId}/tasks/reassign', { params: { path: { personId }, header: { 'Idempotency-Key': key } }, body: { targetId } })),
  pushTest: async (personId: string) => take(await api.POST('/people/{personId}/push-test', path(personId))).devices,
  messengers: async (personId: string) => take(await api.GET('/people/{personId}/messenger', path(personId))).items,
  testMax: async (personId: string) => { take(await api.POST('/people/{personId}/messenger/{channel}/test', { params: { path: { personId, channel: 'max' } } })); },
  unlinkMax: async (personId: string) => {
    const r = await api.DELETE('/people/{personId}/messenger/{channel}', { params: { path: { personId, channel: 'max' } } });
    if (r.error !== undefined) throw r.error;
  },
};
