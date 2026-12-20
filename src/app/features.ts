import { stek } from '../api/stek';
import { useLoad } from './useLoad';

// Какие «Возможности» включены. Пока /me их не отдаёт, читаем /settings; без права на настройки — считаем выключенными.
export function useFeatures(): { residentReplies: boolean } {
  const s = useLoad(() => stek.settings().catch(() => null));
  return { residentReplies: !!s.data?.residentReplies };
}
