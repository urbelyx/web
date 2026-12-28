import rights from '../../../contract/rights.json';
import type { Person } from '../../api/types';
import type { Can } from '../../app/rights';

// Кого и что можно менять в карточке сотрудника (решения владельца 23.12). Справочник прав — из договора; проверяет всё равно ядро.
interface Role { code: string; privileged?: boolean; grants: { permission: string; scope: string }[] }
const byCode = new Map((rights.roles as Role[]).map((r) => [r.code, r]));

/** Администратор, директор и ответственный за сотрудников: назначает и ведёт их только администратор. */
export const isPrivileged = (role: string): boolean => byCode.get(role)?.privileged === true;

/** Права шире одной службы: вход такого сотрудника начальник не ведёт, иначе он вошёл бы с чужими правами. */
const isWide = (role: string): boolean => !!byCode.get(role)?.grants.some((g) => g.scope === 'org' || g.permission === 'people.manage');

/** Имя, телефон, вход и телефоны сотрудника. */
export function mayManage(can: Can, p: Pick<Person, 'roles' | 'memberships'>): boolean {
  if (!can.person('people.manage', p)) return false;
  if (p.roles.some(isPrivileged) && !can('people.privileged')) return false;
  return can.org('people.manage') || !p.roles.some(isWide);
}

/** Роли, службы, «отключить»: только оформление, и никогда себе. */
export const mayAppoint = (can: Can, p: Pick<Person, 'id' | 'roles' | 'memberships'>): boolean => can('people.appoint') && !can.self(p.id) && mayManage(can, p);
