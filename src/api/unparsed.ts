import { api } from './client';
import type { components } from './schema.d';

export type UnparsedMessage = components['schemas']['UnparsedMessage'];
export type CloseReason = components['schemas']['UnparsedCloseReason'];
export type UnparsedList = components['schemas']['UnparsedMessageList'];

/** Сообщения жителей, которые ядро записало, но разобрать не смогло: их читает человек. */
export const unparsed = {
  list: async (): Promise<UnparsedList> => {
    const r = await api.GET('/resident-messages/unparsed', { params: { query: { limit: 100 } } });
    if (r.error !== undefined || !r.data) throw r.error ?? new Error('empty');
    return r.data;
  },
  /** taskId — заявка, которую завели по сообщению; без неё — причина, её прочитает житель. false — его уже закрыл другой сотрудник или разобрало само ядро. */
  close: async (messageId: string, body: components['schemas']['UnparsedClose']): Promise<boolean> => {
    const r = await api.POST('/resident-messages/unparsed/{messageId}/close', { params: { path: { messageId } }, body });
    if (r.error === undefined) return true;
    if ((r.error as { code?: string }).code === 'already_closed') return false;
    throw r.error;
  },
};
