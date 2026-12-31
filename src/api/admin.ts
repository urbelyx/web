import { api } from './client';
import type { DutyShift, Person, Service, Task, WorkType } from './types';

// Запросы разделов «Сотрудники», «Календарь», «Службы и сроки». Ошибку ядра пробрасываем как есть.
function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}
async function done(r: Promise<{ error?: unknown }>): Promise<void> {
  const res = await r;
  if (res.error !== undefined) throw res.error;
}

export type PersonCreate = { name: string; phone?: string; roles: string[]; memberships: Person['memberships']; employerId?: string | null; reason?: string };
export type PersonUpdate = Partial<Omit<PersonCreate, 'phone'>> & { phone?: string | null; active?: boolean; removeShifts?: boolean };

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
  planShifts: async (serviceId: string, personId: string, shifts: { startsAt: string; endsAt: string }[]) =>
    take(await api.POST('/services/{serviceId}/duty/plan', { params: { path: { serviceId } }, body: { personId, shifts } })),
  removeShifts: async (serviceId: string, personId: string, shiftIds: string[]) =>
    take(await api.POST('/services/{serviceId}/duty/plan/remove', { params: { path: { serviceId } }, body: { personId, shiftIds } })),
  removeShift: (serviceId: string, shiftId: string) =>
    done(api.DELETE('/services/{serviceId}/duty/{shiftId}', { params: { path: { serviceId, shiftId } } })),
  updateService: (id: string, body: Partial<Pick<Service, 'title' | 'deliveryMode' | 'escalation' | 'phone' | 'offers'>>) =>
    done(api.PATCH('/services/{serviceId}', { params: { path: { serviceId: id } }, body })),
  createService: (body: { title: string; deliveryMode: Service['deliveryMode']; phone?: string | null }) =>
    done(api.POST('/services', { body })),
  createWorkType: (body: { code: string; title: string; dueMinutes: number; serviceId?: string }) =>
    done(api.POST('/work-types', { body: { notification: false, overHouse: false, universal: false, ...body } })),
  updateWorkType: (id: string, body: { title?: string; dueMinutes?: number; serviceId?: string | null; overHouse?: boolean; specialties?: string[]; universal?: boolean; complexity?: number }) =>
    done(api.PATCH('/work-types/{workTypeId}', { params: { path: { workTypeId: id } }, body })),
};

export type HouseRef = { id: string; addressText: string; active: boolean; serviceId?: string | null; entrances?: number | null; floors?: number | null };

export const houses = {
  find: async (q: string): Promise<HouseRef[]> => take(await api.GET('/houses', { params: { query: { q, limit: 50 } } })).items,
  links: async () => take(await api.GET('/houses/services')).items,
  setLinks: (items: { houseId: string; serviceId: string }[]) => done(api.PUT('/houses/services', { body: { items } })),
};

export type NewTask = { title: string; workTypeId: string; description?: string; offerNote?: string; applicantPhone?: string; serviceId?: string;
  address: { text: string; houseId?: string | null; premise?: string | null; entrance?: string | null } };

/** Ответа ядра нет: обрыв связи или вместо ядра ответил шлюз. Заявка при этом могла уже появиться. */
const NO_ANSWER = { code: 'no_answer' };
export async function createTask(body: NewTask, key: string): Promise<Task> {
  const r = await api.POST('/tasks', { params: { header: { 'Idempotency-Key': key } }, body }).catch(() => { throw NO_ANSWER; });
  const code = (r.error as { code?: unknown } | undefined)?.code;
  if (r.response.status >= 500 && typeof code !== 'string') throw NO_ANSWER;
  return take(r);
}
