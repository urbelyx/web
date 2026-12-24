import type { Me, Task } from '../api/types';

type Scope = Me['grants'][number]['scope'];

// Что видно — только по правам из GET /me. Ядро всё равно проверяет каждое действие само.
export interface Can {
  /** Есть ли право хоть где-то: для разделов и вкладок. */
  (permission: string): boolean;
  /** Право на всю организацию. */
  org: (permission: string) => boolean;
  /** Право в этой службе: охват «организация» — в любой, «служба» — только в своих. */
  in: (permission: string, serviceId: string) => boolean;
  /** Право на эту заявку: охват «своё» — только если человек её исполнитель. */
  task: (permission: string, t: Pick<Task, 'serviceId' | 'assigneeId'>) => boolean;
  /** Это сам человек (например, он же исполнитель заявки). */
  self: (personId: string | null | undefined) => boolean;
  /** Право на сотрудника: все его службы должны быть в охвате. Кого-то из двух служб меняет тот, у кого вся организация. */
  person: (permission: string, p: { memberships: { serviceId: string }[] }) => boolean;
}

export function makeCan(me: Me | null): Can {
  const scopes = new Map<string, Scope>((me?.grants ?? []).map((g) => [g.permission, g.scope]));
  const mine = new Set((me?.memberships ?? []).map((m) => m.serviceId));
  const org = (p: string) => scopes.get(p) === 'org';
  const inService = (p: string, serviceId: string) => org(p) || (scopes.get(p) === 'service' && mine.has(serviceId));
  return Object.assign((p: string) => scopes.has(p), {
    org,
    in: inService,
    task: (p: string, t: Pick<Task, 'serviceId' | 'assigneeId'>) => (scopes.get(p) === 'own' ? t.assigneeId === me?.userId : inService(p, t.serviceId)),
    self: (id: string | null | undefined) => !!id && id === me?.userId,
    person: (p: string, x: { memberships: { serviceId: string }[] }) => org(p) || (scopes.has(p) && x.memberships.every((m) => inService(p, m.serviceId))),
  });
}
