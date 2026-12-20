import { api } from './client';
import type { DutyShift, Person, Service, WorkType } from './types';

// Запросы разделов «Сотрудники», «Дежурства», «Службы и сроки». Ошибку ядра пробрасываем как есть.
function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}
async function done(r: Promise<{ error?: unknown }>): Promise<void> {
  const res = await r;
  if (res.error !== undefined) throw res.error;
}

export type PersonCreate = { name: string; phone?: string; roles: string[]; memberships: Person['memberships'] };
export type PersonUpdate = Partial<Omit<PersonCreate, 'phone'>> & { phone?: string | null; active?: boolean };

export const admin = {
  people: async (): Promise<Person[]> => take(await api.GET('/people')).items,
  services: async (): Promise<Service[]> => take(await api.GET('/services')).items,
  workTypes: async (): Promise<WorkType[]> => take(await api.GET('/work-types')).items,
  createPerson: async (body: PersonCreate): Promise<Person> => take(await api.POST('/people', { body })),
  updatePerson: (id: string, body: PersonUpdate) => done(api.PATCH('/people/{personId}', { params: { path: { personId: id } }, body })),
  setLogin: (id: string, login: string, temporaryPassword: string) =>
    done(api.PUT('/people/{personId}/credentials', { params: { path: { personId: id } }, body: { login, temporaryPassword } })),
  duty: async (serviceId: string, from: string, to: string): Promise<DutyShift[]> =>
    take(await api.GET('/services/{serviceId}/duty', { params: { path: { serviceId }, query: { from, to } } })).items,
  addShift: (serviceId: string, personId: string, startsAt: string, endsAt: string) =>
    done(api.POST('/services/{serviceId}/duty', { params: { path: { serviceId } }, body: { personId, startsAt, endsAt } })),
  removeShift: (serviceId: string, shiftId: string) =>
    done(api.DELETE('/services/{serviceId}/duty/{shiftId}', { params: { path: { serviceId, shiftId } } })),
  updateService: (id: string, body: Partial<Pick<Service, 'title' | 'deliveryMode' | 'escalation'>>) =>
    done(api.PATCH('/services/{serviceId}', { params: { path: { serviceId: id } }, body })),
  updateWorkType: (id: string, body: { title?: string; dueMinutes?: number; serviceId?: string | null }) =>
    done(api.PATCH('/work-types/{workTypeId}', { params: { path: { workTypeId: id } }, body })),
};
