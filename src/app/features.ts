import { api } from '../api/client';
import { useLoad } from './useLoad';

type Features = { messengerLogin: boolean; aiSuggestions: boolean; residentReplies: boolean };
const OFF: Features = { messengerLogin: false, aiSuggestions: false, residentReplies: false };

// Какие «Возможности» включены в организации (GET /me.features, договор 0.25). Нет ответа — считаем выключенными.
export function useFeatures(): Features {
  const me = useLoad(async () => (await api.GET('/me')).data?.features ?? OFF);
  return me.data ?? OFF;
}
