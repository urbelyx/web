import { api } from './client';
import type { components } from './schema.d';

// Домовые чаты: какой чат какого дома и о чём пишут за 7 дней. Переписки, имён и телефонов в ответах ядра нет.
type S = components['schemas'];
export type HouseChat = S['HouseChat'];
export type ChatState = S['HouseChatState'];
export type HouseChatTopics = S['HouseChatTopicsList']['items'][number];

function take<T>(r: { data?: T; error?: unknown }): T {
  if (r.error !== undefined || r.data === undefined) throw r.error ?? new Error('empty');
  return r.data;
}

export const houseChats = {
  list: async (): Promise<HouseChat[]> => take(await api.GET('/house-chats')).items,
  update: async (id: string, body: { houseId: string | null; hidden?: boolean }): Promise<HouseChat> =>
    take(await api.PUT('/house-chats/{houseChatId}', { params: { path: { houseChatId: id } }, body: { hidden: false, ...body } })),
  ofHouse: async (houseId: string): Promise<HouseChatTopics[]> => take(await api.GET('/houses/{houseId}/chats', { params: { path: { houseId } } })).items,
};
