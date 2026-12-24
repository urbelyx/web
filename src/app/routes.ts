import { useEffect, useState } from 'react';
import type { Can } from './rights';

// Разделы панели. Пункт меню виден только тому, у кого есть право (из GET /me); проверяет всё равно ядро.
export type RouteKey = 'tasks' | 'signals' | 'handovers' | 'standins' | 'duty' | 'outages' | 'people' | 'services' | 'houses' | 'partners' | 'reference' | 'calls' | 'absences' | 'journal' | 'settings' | 'debts' | 'power' | 'accounts' | 'profile' | 'help';
export interface Route { key: RouteKey; title: string; icon: string; right: string; or?: string; group: 'work' | 'org' | 'help' | 'me' }

export const ROUTES: Route[] = [
  { key: 'tasks', title: 'Заявки', icon: 'tasks', right: 'tasks.view', group: 'work' },
  { key: 'signals', title: 'Сигналы', icon: 'signal', right: 'self.view', group: 'work' },
  { key: 'handovers', title: 'Передачи', icon: 'swap', right: 'tasks.view', group: 'work' },
  { key: 'duty', title: 'Дежурства', icon: 'duty', right: 'services.view', group: 'work' },
  { key: 'absences', title: 'Отсутствия', icon: 'away', right: 'services.view', group: 'work' },
  { key: 'standins', title: 'Замещения', icon: 'shield', right: 'services.view', group: 'work' },
  { key: 'accounts', title: 'Жители', icon: 'user', right: 'accounts.view', group: 'work' },
  { key: 'debts', title: 'Должники', icon: 'rub', right: 'debts.view', group: 'work' },
  { key: 'power', title: 'Свет должникам', icon: 'bolt', right: 'power.manage', group: 'work' },
  { key: 'outages', title: 'Отключения', icon: 'notices', right: 'outages.view', or: 'standins.manage', group: 'work' },
  { key: 'people', title: 'Сотрудники', icon: 'people', right: 'people.view', group: 'org' },
  { key: 'services', title: 'Службы и сроки', icon: 'services', right: 'settings.manage', group: 'org' },
  { key: 'houses', title: 'Дома и участки', icon: 'houses', right: 'settings.manage', group: 'org' },
  { key: 'partners', title: 'Организации', icon: 'org', right: 'partners.manage', group: 'org' },
  { key: 'calls', title: 'Звонки СТЭК', icon: 'calls', right: 'settings.manage', group: 'org' },
  { key: 'reference', title: 'Справка бота', icon: 'book', right: 'settings.manage', group: 'org' },
  { key: 'settings', title: 'Возможности', icon: 'toggle', right: 'settings.manage', group: 'org' },
  { key: 'journal', title: 'Журнал', icon: 'journal', right: 'journal.view', group: 'org' },
  { key: 'help', title: 'Как работать', icon: 'book', right: 'tasks.view', group: 'help' },
  { key: 'profile', title: 'Профиль', icon: 'user', right: 'self.view', group: 'me' },
];

/** «Передачи» нужны тому, кто просит, отвечает и решает, и директору — для контроля. */
export const seesHandovers = (can: Can) => can('tasks.handover') || can.org('tasks.view');

export const routesFor = (can: Can) => ROUTES.filter((r) => (can(r.right) || (!!r.or && can(r.or))) && (r.key !== 'handovers' || seesHandovers(can)));

const read = (): string => window.location.hash.replace(/^#\/?/, '');

// Раздел в адресе (#/people), для заявок ещё и сама заявка (#/tasks/номер в ядре): обновление страницы и «назад» в браузере работают как ожидается.
export function useRoute(allowed: Route[]): [RouteKey, (k: RouteKey, item?: string) => void, string | null] {
  const [hash, setHash] = useState(read);
  useEffect(() => {
    const on = () => setHash(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const [key, item] = hash.split('/');
  const found = allowed.find((r) => r.key === key) ?? allowed[0];
  const go = (k: RouteKey, id?: string) => { window.location.hash = id ? `/${k}/${id}` : `/${k}`; };
  return [found?.key ?? 'tasks', go, found?.key === key && item ? item : null];
}
