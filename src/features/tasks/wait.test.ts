import { describe, expect, it } from 'vitest';
import type { Me } from '../../api/types';
import { makeCan } from '../../app/rights';
import { task } from './fixtures';
import { canWait, dayAfter, waitDays, waitingToo, waitLine, waitText } from './wait';

const me = (scope: string, ...grants: string[]) => makeCan({ userId: 'u', grants: grants.map((permission) => ({ permission, scope, ...(scope === 'service' && { serviceIds: ['s-jeu1'] }) })), memberships: [{ serviceId: 's-jeu1' }, { serviceId: 's-jeu3' }] } as unknown as Me);
const wait = { reason: 'material', until: '2026-12-30', note: null, since: '2026-12-26T10:00:00Z', by: { id: 'u', name: 'П' } } as const;

describe('ожидание', () => {
  it('словами', () => {
    expect(waitLine(task({ id: '1', wait }))).toBe('ждёт материал до 30.12');
    expect(waitLine(task({ id: '1' }))).toBeNull();
    expect(waitText('no_time', '2027-01-05')).toBe('отложена до 05.01');
    expect([waitingToo(2), waitingToo(0), waitingToo(undefined)]).toEqual([', ждут 2', '', '']);
    expect(dayAfter(1, new Date(2026, 11, 31, 23).getTime())).toBe('2027-01-01');
  });
  it('откладывает исполнитель свою, мастер и начальник в своей службе; диспетчер и чужая служба — нет', () => {
    const mine = task({ id: '1', status: 'assigned', assigneeId: 'u' });
    const other = task({ id: '2', status: 'in_progress', assigneeId: 'x' });
    const worker = me('own', 'tasks.complete');
    expect([canWait(mine, worker), canWait(other, worker)]).toEqual([true, false]);
    expect(canWait(other, me('service', 'tasks.assign'))).toBe(true);
    expect(canWait({ ...other, serviceId: 's-jeu2' }, me('service', 'tasks.assign'))).toBe(false);
    expect(canWait(other, me('org', 'tasks.assign'))).toBe(false);
  });
  it('мастер одной службы, работник другой: там откладывает только свою', () => {
    const master = me('service', 'tasks.assign', 'tasks.complete');
    const there = task({ id: '3', status: 'assigned', serviceId: 's-jeu3', assigneeId: 'x' });
    expect([canWait(there, master), canWait({ ...there, assigneeId: 'u' }, master)]).toEqual([false, true]);
  });
  it('дольше 30 дней — только начальник и заместитель в своей службе', () => {
    const chief = me('service', 'tasks.assign', 'tasks.handover');
    const days = (serviceId: string, who = chief) => waitDays({ serviceId }, who);
    expect([days('s-jeu1'), days('s-jeu3')]).toEqual([366, 30]);
    expect([days('s-jeu1', me('service', 'tasks.assign')), days('s-jeu1', me('own', 'tasks.complete')), days('s-jeu1', me('org', 'tasks.handover'))]).toEqual([30, 30, 30]);
  });
  it('аварию, новую и сданную не откладывают', () => {
    const chief = me('service', 'tasks.assign');
    for (const over of [{ status: 'new' }, { status: 'done' }, { status: 'assigned', emergency: true }, { status: 'assigned', quiet: true }] as const) {
      expect(canWait(task({ id: '1', assigneeId: 'x', ...over }), chief)).toBe(false);
    }
  });
});
