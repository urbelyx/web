import { describe, expect, it } from 'vitest';
import type { Absence } from '../../api/staff';
import type { Me, Person, Service } from '../../api/types';
import { dayAfter, daysOf, midnight, startOf } from './days';
import { emptyDays, hours, kindOf, ownService, rowOf, rowsOf, type Data, type Shift } from './rows';

const iso = (s: string) => new Date(s).toISOString();
const sh = (personId: string, a: string, b: string, serviceId = 's1'): Shift => ({ id: `${personId}${a}${serviceId}`, personId, serviceId, serviceTitle: serviceId, startsAt: iso(a), endsAt: iso(b) });
const off = (personId: string, from: string, to: string, kind: Absence['kind'] = 'sick'): Absence => ({ id: `${personId}${from}`, personId, personName: 'Имя', kind, startsAt: new Date(midnight(from)).toISOString(), endsAt: new Date(dayAfter(to)).toISOString(), createdAt: '' });
const person = (id: string, name: string, services: string[], active = true) => ({ id, name, active, memberships: services.map((serviceId) => ({ serviceId, position: 'worker' })) }) as unknown as Person;
const service = (id: string) => ({ id, title: id }) as unknown as Service;
const december = daysOf('month', startOf('month', midnight('2026-12-15')));
const p1 = { id: 'p1', name: 'Петров', services: ['s1'] };
const row = (shifts: Shift[], away: Absence[] = []) => rowOf(p1, { shifts, away }, december);
const NOW = midnight('2026-12-15');
const me = { userId: 'u', name: 'Я' };

it('переведённого в другую службу видно в прежней по отработанным сменам', () => {
  const data: Data = { services: [service('s1')], people: [], away: [], shifts: [{ ...sh('moved', '2026-12-03T08:00', '2026-12-03T20:00'), personName: 'Уехал' }, sh('x', '2026-12-03T08:00', '2026-12-03T20:00')] };
  expect(rowsOf(data, december, 's1', me, NOW)).toMatchObject([{ id: 'moved', name: 'Уехал', minutes: 12 * 60 }]);
});

describe('часы по графику', () => {
  it('ночная смена делится между днями, а край месяца в чужой месяц не попадает', () => {
    const r = row([sh('p1', '2026-12-10T20:00', '2026-12-11T08:00'), sh('p1', '2026-12-31T20:00', '2027-01-01T08:00')]);
    expect(r.cells[9]!.minutes).toBe(4 * 60);
    expect(r.cells[10]!.minutes).toBe(8 * 60);
    expect(r.minutes).toBe(16 * 60);
  });

  it('одинаковые и пересекающиеся смены считаются один раз, в том числе в двух службах', () => {
    expect(row([sh('p1', '2026-12-10T08:00', '2026-12-10T20:00'), sh('p1', '2026-12-10T08:00', '2026-12-10T20:00'), sh('p1', '2026-12-10T18:00', '2026-12-10T22:00', 's2')]).minutes).toBe(14 * 60);
  });

  it('больничный вычитается, а смена в эти дни отмечена: нужен другой', () => {
    const r = row([sh('p1', '2026-12-10T20:00', '2026-12-11T08:00'), sh('p1', '2026-12-12T08:00', '2026-12-12T20:00')], [off('p1', '2026-12-11', '2026-12-12')]);
    expect(r.minutes).toBe(4 * 60);
    expect(r.awayDays).toBe(2);
    // Первой смене замена нужна с полуночи до её конца, второй — на всю.
    expect([...r.gaps.values()]).toEqual([Date.parse(iso('2026-12-11T08:00')), Date.parse(iso('2026-12-12T20:00'))]);
    expect(r.bars).toMatchObject([{ from: 10, to: 11, lane: 0 }]);
  });

  it('смен нет — это не ноль часов', () => {
    expect(row([])).toMatchObject({ planned: false, minutes: 0 });
    expect(row([sh('p1', '2026-12-12T08:00', '2026-12-12T20:00')], [off('p1', '2026-12-12', '2026-12-12')])).toMatchObject({ planned: true, minutes: 0 });
  });

  it('пересекающиеся отсутствия не прячут друг друга, соседние стоят в одну строку', () => {
    expect(row([], [off('p1', '2026-12-01', '2026-12-10', 'vacation'), off('p1', '2026-12-08', '2026-12-14'), off('p1', '2026-12-11', '2026-12-12', 'other')]).bars.map((b) => b.lane)).toEqual([0, 1, 0]);
  });

  it('одна смена — одна отметка в день начала, назавтра только хвост; край месяца тоже', () => {
    const r = row([sh('p1', '2026-11-30T08:00', '2026-12-01T08:00'), sh('p1', '2026-12-04T08:00', '2026-12-05T08:00')]);
    expect(r.cells.flatMap((c, i) => c.starts.map(() => i))).toEqual([3]);
    expect(r.cells.flatMap((c, i) => c.tails.map(() => i))).toEqual([0, 4]);
  });

  it('день, ночь, сутки', () => {
    const k = (a: string, b: string) => kindOf({ startsAt: iso(a), endsAt: iso(b) });
    expect([k('2026-12-10T08:00', '2026-12-10T20:00'), k('2026-12-10T16:00', '2026-12-11T00:00'), k('2026-12-10T08:00', '2026-12-10T16:30')]).toEqual(['day', 'day', 'day']);
    expect([k('2026-12-10T20:00', '2026-12-11T08:00'), k('2026-12-10T00:00', '2026-12-10T08:00')]).toEqual(['night', 'night']);
    expect(k('2026-12-10T08:00', '2026-12-11T08:00')).toBe('full');
  });

  it('короткой полосе дают место под слово, у края месяца — слева; дни отсутствия те же', () => {
    const r = rowOf(p1, { shifts: [], away: [off('p1', '2026-12-05', '2026-12-05'), off('p1', '2026-12-07', '2026-12-07'), off('p1', '2026-12-31', '2026-12-31')] }, december, { sick: 3 });
    expect(r.bars).toMatchObject([{ from: 4, to: 4, a: 4, b: 6, lane: 0 }, { from: 6, a: 6, b: 8, lane: 1 }, { from: 30, to: 30, a: 28, b: 30, lane: 0 }]);
    expect(r.awayDays).toBe(3);
  });

  it('запись часов', () => expect([0, 720, 450, 440].map(hours)).toEqual(['0', '12', '7,5', '7:20']));
});

describe('строки календаря', () => {
  const data: Data = { services: [service('s1'), service('s2')], away: [], shifts: [sh('old', '2026-12-03T08:00', '2026-12-03T20:00')],
    people: [person('b', 'Борисов', ['s2']), person('a', 'Яковлев', ['s1']), person('old', 'Ушедший', ['s1'], false), person('gone', 'Давно ушедший', ['s1'], false), person('d', 'Директоров', [])] };

  it('по службам и имени; отключённый виден, только пока у него были смены; без службы и записей не показываем', () => {
    expect(rowsOf(data, december, '', me, NOW).map((r) => r.id)).toEqual(['old', 'a', 'b']);
    expect(rowsOf(data, december, 's2', me, NOW).map((r) => r.id)).toEqual(['b']);
  });

  it('отключённый: прошлые смены остаются, будущие в часы не идут и ждут замены', () => {
    const d: Data = { ...data, shifts: [...data.shifts, sh('old', '2026-12-20T08:00', '2026-12-20T20:00')] };
    const r = rowsOf(d, december, 's1', me, NOW).find((x) => x.id === 'old')!;
    expect(r.minutes).toBe(12 * 60);
    expect([...r.gaps.values()]).toEqual([Date.parse(iso('2026-12-20T20:00'))]);
    expect(rowsOf(d, december, 's1', me, NOW).find((x) => x.id === 'a')!.gone).toBeUndefined();
  });

  it('работник без права видеть сотрудников видит себя и отсутствующих', () => {
    const d: Data = { ...data, people: [], shifts: [sh('u', '2026-12-03T08:00', '2026-12-03T20:00'), sh('x', '2026-12-03T08:00', '2026-12-03T20:00')], away: [off('y', '2026-12-05', '2026-12-06')] };
    expect(rowsOf(d, december, '', me, NOW).map((r) => r.id).sort()).toEqual(['u', 'y']);
  });

  it('никого на смене: отсутствующий, отключённый и смена в другой службе не считаются', () => {
    const week = daysOf('week', startOf('week', midnight('2026-12-16')));
    const d: Data = { ...data, away: [off('a', '2026-12-17', '2026-12-17')],
      shifts: [sh('a', '2026-12-16T08:00', '2026-12-16T20:00'), sh('a', '2026-12-17T08:00', '2026-12-17T20:00'), sh('old', '2026-12-18T08:00', '2026-12-18T20:00'), sh('b', '2026-12-19T08:00', '2026-12-19T20:00', 's2')] };
    expect(emptyDays(rowsOf(d, week, 's1', me, NOW), 's1', d, week, midnight('2026-12-16')).map((x) => x.n)).toEqual([17, 18, 19, 20]);
  });
});

describe('какая служба открыта сразу', () => {
  const list = [service('s1'), service('s2'), service('s3')];
  const mine = (...m: [string, 'worker' | 'master' | 'chief'][]) => ownService(list, { memberships: m.map(([serviceId, position]) => ({ serviceId, serviceName: '', position })) } as Me);
  it('своя; из нескольких — где начальник или мастер; своей нет — все', () => {
    expect([mine(['s2', 'worker']), mine(['s3', 'worker'], ['s2', 'worker']), mine(['s1', 'worker'], ['s3', 'chief']), mine(), mine(['чужая', 'chief'])]).toEqual(['s2', 's2', 's3', '', '']);
  });
  it('кадровик ведёт график всех: открыты все службы, даже если сам числится в одной; руководителю — его', () => {
    const as = (position: 'worker' | 'chief') => ownService(list, { memberships: [{ serviceId: 's2', serviceName: '', position }] } as Me, true);
    expect([as('worker'), as('chief')]).toEqual(['', 's2']);
  });
});

describe('дни', () => {
  it('месяц целиком, неделя с понедельника', () => {
    expect(december).toHaveLength(31);
    expect(daysOf('month', startOf('month', midnight('2028-02-10')))).toHaveLength(29);
    expect(daysOf('week', startOf('week', midnight('2026-12-27'))).map((d) => d.n)).toEqual([21, 22, 23, 24, 25, 26, 27]);
  });
});
