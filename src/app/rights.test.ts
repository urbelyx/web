import { describe, expect, it } from 'vitest';
import type { Me } from '../api/types';
import { makeCan } from './rights';

const me = (scope: 'own' | 'service' | 'org', services: string[]): Me => ({
  userId: 'u', orgId: 'o', name: 'Проверка', roles: [],
  grants: [{ permission: 'tasks.assign', scope }, { permission: 'people.manage', scope }],
  memberships: services.map((serviceId) => ({ serviceId, serviceName: serviceId })),
});

describe('права с охватом', () => {
  it('«служба» действует только в своих службах', () => {
    const can = makeCan(me('service', ['s1']));
    expect(can('tasks.assign')).toBe(true);
    expect(can.org('tasks.assign')).toBe(false);
    expect([can.in('tasks.assign', 's1'), can.in('tasks.assign', 's2')]).toEqual([true, false]);
    expect(can.in('tasks.confirm', 's1')).toBe(false);
  });
  it('«организация» — в любой, «своё» — только свои заявки', () => {
    expect(makeCan(me('org', [])).in('tasks.assign', 's9')).toBe(true);
    const own = makeCan(me('own', ['s1']));
    expect(own.task('tasks.assign', { serviceId: 's1', assigneeId: 'u' })).toBe(true);
    expect(own.task('tasks.assign', { serviceId: 's1', assigneeId: 'x' })).toBe(false);
  });
  it('сотрудника двух служб меняет только тот, кому видны обе', () => {
    const both = { memberships: [{ serviceId: 's1' }, { serviceId: 's2' }] };
    expect(makeCan(me('service', ['s1'])).person('people.manage', both)).toBe(false);
    expect(makeCan(me('service', ['s1', 's2'])).person('people.manage', both)).toBe(true);
    expect(makeCan(me('org', [])).person('people.manage', both)).toBe(true);
  });
  it('пока «кто я» не загружен, ничего нельзя', () => {
    const can = makeCan(null);
    expect([can('tasks.view'), can.in('tasks.assign', 's1'), can.person('people.manage', { memberships: [] })]).toEqual([false, false, false]);
  });
});
