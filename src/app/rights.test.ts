import { describe, expect, it } from 'vitest';
import type { Me } from '../api/types';
import { makeCan } from './rights';

const me = (scope: 'own' | 'service' | 'org', services: string[], where = services): Me => ({
  userId: 'u', orgId: 'o', name: 'Проверка', roles: [],
  grants: ['tasks.assign', 'people.manage', 'tasks.complete'].map((permission) => ({ permission, scope, ...(scope === 'service' && { serviceIds: where }) })),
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
  it('мастер в одной службе и работник в другой: в другой только свои заявки', () => {
    const can = makeCan(me('service', ['s1', 's2'], ['s1']));
    expect([can.in('tasks.assign', 's1'), can.in('tasks.assign', 's2')]).toEqual([true, false]);
    expect(can.task('tasks.complete', { serviceId: 's2', assigneeId: 'u' })).toBe(true);
    expect(can.task('tasks.complete', { serviceId: 's2', assigneeId: 'x' })).toBe(false);
    // Раздавать заявки работник не вправе, даже свои.
    expect(can.task('tasks.assign', { serviceId: 's2', assigneeId: 'u' })).toBe(false);
    expect(can.person('people.manage', { memberships: [{ serviceId: 's1' }, { serviceId: 's2' }] })).toBe(false);
  });
  it('пустой список служб — право не действует нигде; замещение — в чужой для человека службе', () => {
    expect(makeCan(me('service', ['s1'], [])).in('tasks.assign', 's1')).toBe(false);
    expect(makeCan(me('service', ['s1'], ['s3'])).in('tasks.assign', 's3')).toBe(true);
  });
  it('пока «кто я» не загружен, ничего нельзя', () => {
    const can = makeCan(null);
    expect([can('tasks.view'), can.in('tasks.assign', 's1'), can.person('people.manage', { memberships: [] })]).toEqual([false, false, false]);
  });
});
