import { api } from './client';
import type { components } from './schema';
import type { Task } from './types';

// Другие организации (обслуживающие и подрядчики), договорённости с ними и чей дом. Решает и проверяет ядро.
type S = components['schemas'];
export type Partner = S['Partner'];
export type PartnerKind = S['PartnerKind'];
export type PartnerInput = S['PartnerInput'];
export type PartnerPatch = S['PartnerPatch'];
export type Agreement = S['Agreement'];
export type AgreementInput = S['AgreementInput'];
export type HouseStanding = S['HouseStanding'];
export type HouseOwnerInput = S['HouseOwnerInput'];
export type ReferralInput = S['ReferralInput'];

function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}
async function done(r: Promise<{ error?: unknown }>): Promise<void> {
  const res = await r;
  if (res.error !== undefined) throw res.error;
}

export const partners = {
  list: async (archived = false): Promise<Partner[]> => take(await api.GET('/partners', { params: { query: { archived } } })).items,
  create: (body: PartnerInput) => done(api.POST('/partners', { body })),
  update: (id: string, body: PartnerPatch) => done(api.PATCH('/partners/{partnerId}', { params: { path: { partnerId: id } }, body })),
  agreements: async (): Promise<Agreement[]> => take(await api.GET('/agreements')).items,
  agree: (body: AgreementInput) => done(api.POST('/agreements', { body })),
  endAgreement: (id: string, validTo: string) => done(api.POST('/agreements/{agreementId}/end', { params: { path: { agreementId: id } }, body: { validTo } })),
};

export const standing = {
  get: async (houseId: string, workTypeId?: string | null): Promise<HouseStanding> =>
    take(await api.GET('/houses/{houseId}/standing', { params: { path: { houseId }, query: workTypeId ? { workTypeId } : {} } })),
  decide: (houseId: string, body: HouseOwnerInput) => done(api.POST('/houses/{houseId}/owner', { params: { path: { houseId } }, body })),
};

export const refer = (t: Task, key: string, body: Omit<ReferralInput, 'expectedVersion'>) =>
  done(api.POST('/tasks/{taskId}/referral', { params: { path: { taskId: t.id }, header: { 'Idempotency-Key': key } }, body: { ...body, expectedVersion: t.version } }));

export type PartnerWorkOutcome = S['PartnerWorkOutcome'];
/** Чем кончилась работа другой организации. Заявка остаётся открытой в любом случае. */
export const endPartnerWork = (t: Task, key: string, outcome: PartnerWorkOutcome, note: string) =>
  done(api.POST('/tasks/{taskId}/partner-work/end', { params: { path: { taskId: t.id }, header: { 'Idempotency-Key': key } }, body: { outcome, ...(note ? { note } : {}), expectedVersion: t.version } }));

/** Телефон заполнен и проверен: только такой можно дать жителю. */
export const contactReady = (p: Partner) => !!p.phone && !!p.contactCheckedAt;
/** Кому сейчас можно передать обращение по этому дому и виду работ. */
export const canPassTo = (s: HouseStanding | null): Set<string | null> =>
  new Set((s?.serving ?? []).filter((a) => a.performer === 'partner' && a.referralAllowed && !a.emergencyOnly).map((a) => a.partnerId));
