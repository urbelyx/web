import { api } from './client';
import type { components } from './schema.d';

export type FailedMessage = components['schemas']['FailedMessage'];

export const failed = {
  list: async (): Promise<FailedMessage[]> => {
    const r = await api.GET('/resident-messages/failed', { params: { query: { limit: 100 } } });
    if (r.error !== undefined || !r.data) throw r.error ?? new Error('empty');
    return r.data.items;
  },
  retry: async (messageId: string): Promise<void> => {
    const r = await api.POST('/resident-messages/failed/{messageId}/retry', { params: { path: { messageId } } });
    if (r.error !== undefined) throw r.error;
  },
};
