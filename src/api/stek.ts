import { api } from './client';
import type { components } from './schema.d';

// Словари звонков учётной системы (СТЭК) и правила организации. Каждый словарь ядро заменяет целиком.
type S = components['schemas'];
export type TopicCode = S['TopicCode'];
export type UnknownTopic = S['UnknownTopic'];
export type RouteCode = S['RouteCode'];
export type TopicHint = S['TopicHint'];
export type OrgSettings = S['OrgSettings'];
export type AiStatus = S['AiStatus'];
export type AiBudgetChange = S['AiBudgetChange'];

function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}

export const stek = {
  topics: async (): Promise<TopicCode[]> => take(await api.GET('/integration/topic-codes')).items,
  unknown: async (): Promise<UnknownTopic[]> => take(await api.GET('/integration/topic-codes/unknown')).items,
  // applyToOpen: открытые заявки с нераспознанной темой сразу получают вид работ. Возвращает, сколько разобрано.
  setTopics: async (items: TopicCode[]): Promise<number> =>
    take(await api.PUT('/integration/topic-codes', { params: { query: { applyToOpen: true } }, body: { items } })).applied ?? 0,
  routes: async (): Promise<RouteCode[]> => take(await api.GET('/integration/route-codes')).items,
  setRoutes: async (items: RouteCode[]): Promise<void> => { take(await api.PUT('/integration/route-codes', { body: { items } })); },
  hints: async (): Promise<TopicHint[]> => take(await api.GET('/integration/topic-hints')).items,
  setHints: async (items: TopicHint[]): Promise<void> => { take(await api.PUT('/integration/topic-hints', { body: { items } })); },
  check: async (text: string, workTypeId: string | null): Promise<string | null> =>
    take(await api.POST('/integration/topic-hints/check', { body: { items: [{ text, workTypeId }] } })).items[0]?.label ?? null,
  settings: async (): Promise<OrgSettings> => take(await api.GET('/settings')),
  aiStatus: async (): Promise<AiStatus> => take(await api.GET('/ai/status')),
  setAiBudget: async (body: AiBudgetChange): Promise<void> => { take(await api.PATCH('/ai/budget', { body })); },
  setSettings: async (body: Partial<OrgSettings>): Promise<void> => { take(await api.PATCH('/settings', { body })); },
};

export const CONNECTOR = 'accounting';

// Ядро заменяет словарь целиком и версии у словаря нет. Перед сохранением сверяем, что список в ядре
// тот же, что был открыт: иначе правки другого сотрудника молча пропали бы.
export async function unchanged<T>(load: () => Promise<T[]>, opened: T[]): Promise<void> {
  if (JSON.stringify(await load()) !== JSON.stringify(opened)) {
    throw { code: 'list_changed', message: 'Список уже изменил другой сотрудник. Обновите страницу и внесите правки заново.' };
  }
}
