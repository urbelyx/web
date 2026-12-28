import { api } from './client';
import type { components } from './schema.d';

// Замещение начальника и поручение приёмки мастеру (договор 0.36.0).
type S = components['schemas'];
export type StandIn = S['StandIn'];
export type StandInKind = S['StandInKind'];
export type Responsible = S['Responsible'];
export type ResponsiblePerson = S['ResponsiblePerson'];

function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}
const p = (serviceId: string) => ({ params: { path: { serviceId } } });

export const standIns = {
  responsible: async (serviceId: string): Promise<Responsible> => take(await api.GET('/services/{serviceId}/responsible', p(serviceId))),
  list: async (serviceId: string): Promise<StandIn[]> => take(await api.GET('/services/{serviceId}/stand-ins', p(serviceId))).items,
  create: async (serviceId: string, body: S['StandInCreate']): Promise<void> => { take(await api.POST('/services/{serviceId}/stand-ins', { ...p(serviceId), body })); },
  end: async (serviceId: string, standInId: string, reason: string): Promise<void> => {
    take(await api.POST('/services/{serviceId}/stand-ins/{standInId}/end', { params: { path: { serviceId, standInId } }, body: { reason } }));
  },
  order: async (serviceId: string) => take(await api.GET('/services/{serviceId}/deputy-order', p(serviceId))).items,
  setOrder: async (serviceId: string, personIds: string[], reason: string): Promise<void> => {
    take(await api.PUT('/services/{serviceId}/deputy-order', { ...p(serviceId), body: { personIds, reason } }));
  },
};
