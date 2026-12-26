import rights from '../../contract/rights.json';
import type { Me, Task } from '../api/types';

type Grant = Me['grants'][number];

// Права работника на свои заявки — из договора. Они остаются и там, где должность не даёт прав на всю службу.
const OWN = new Set(rights.roles.find((r) => r.code === 'worker')?.grants.filter((g) => g.scope === 'own').map((g) => g.permission));

// Что видно — только по правам из GET /me. Ядро всё равно проверяет каждое действие само.
export interface Can {
  /** Есть ли право хоть где-то: для разделов и вкладок. */
  (permission: string): boolean;
  /** Право на всю организацию. */
  org: (permission: string) => boolean;
  /** Право в этой службе: охват «организация» — в любой, «служба» — только там, где назвало ядро (serviceIds): это не всегда все свои. */
  in: (permission: string, serviceId: string) => boolean;
  /** Право на эту заявку: «своё» — только если человек её исполнитель. Мастер в чужой службе — работник: там его только свои заявки. */
  task: (permission: string, t: Pick<Task, 'serviceId' | 'assigneeId'>) => boolean;
  /** Это сам человек (например, он же исполнитель заявки). */
  self: (personId: string | null | undefined) => boolean;
  /** Право на сотрудника: все его службы должны быть в охвате. Кого-то из двух служб меняет тот, у кого вся организация. */
  person: (permission: string, p: { memberships: { serviceId: string }[] }) => boolean;
}

export function makeCan(me: Me | null): Can {
  const grants = new Map<string, Grant>((me?.grants ?? []).map((g) => [g.permission, g]));
  const mine = new Set((me?.memberships ?? []).map((m) => m.serviceId));
  const org = (p: string) => grants.get(p)?.scope === 'org';
  const inService = (p: string, serviceId: string) => org(p) || !!grants.get(p)?.serviceIds?.includes(serviceId);
  const own = (p: string, t: Pick<Task, 'serviceId' | 'assigneeId'>) => t.assigneeId === me?.userId
    && (grants.get(p)?.scope === 'own' || (grants.has(p) && OWN.has(p) && mine.has(t.serviceId)));
  return Object.assign((p: string) => grants.has(p), {
    org,
    in: inService,
    task: (p: string, t: Pick<Task, 'serviceId' | 'assigneeId'>) => !!me && (inService(p, t.serviceId) || own(p, t)),
    self: (id: string | null | undefined) => !!id && id === me?.userId,
    person: (p: string, x: { memberships: { serviceId: string }[] }) => org(p) || (grants.has(p) && x.memberships.every((m) => inService(p, m.serviceId))),
  });
}
