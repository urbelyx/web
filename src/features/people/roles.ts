// Названия ролей и должностей для людей. Коды — из договора (rights.json).
export const ROLE: Record<string, string> = {
  dispatcher: 'Диспетчер', chief: 'Начальник участка', master: 'Мастер', worker: 'Работник', director: 'Директор', admin: 'Администратор', personnel: 'Ответственный за сотрудников',
};
export const ROLES = ['dispatcher', 'chief', 'master', 'worker', 'director', 'personnel', 'admin'];
export const POSITION: Record<string, string> = { worker: 'исполнитель', master: 'мастер', chief: 'начальник' };
export type PositionKey = 'worker' | 'master' | 'chief';

// Временный пароль: 12 знаков без похожих букв, человек сменит его при первом входе.
export function tempPassword(): string {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => abc[b % abc.length]).join('');
}
