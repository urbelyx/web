import { describe, expect, it } from 'vitest';
import { planOf, repeatDays, untilOf } from './repeat';

const iso = (s: string) => new Date(s).toISOString();
const days = (l: string[]) => l.map((d) => d.slice(5));

describe('повтор графика', () => {
  it('сутки через трое и два через два считаются от первого дня и переходят через год', () => {
    expect(days(repeatDays('2026-12-26', '2027-01-07', 'day3'))).toEqual(['12-26', '12-30', '01-03', '01-07']);
    expect(days(repeatDays('2026-12-30', '2027-01-05', 'two2'))).toEqual(['12-30', '12-31', '01-03', '01-04']);
  });

  it('будни без субботы и воскресенья, даже если начали с субботы', () => {
    expect(days(repeatDays('2026-12-26', '2027-01-04', 'work'))).toEqual(['12-28', '12-29', '12-30', '12-31', '01-01', '01-04']);
  });

  it('срок в месяц и в три, конец короткого месяца; три месяца помещаются в предел ядра', () => {
    expect(untilOf('2026-12-28', 1)).toBe('2027-01-27');
    expect(untilOf('2026-12-28', 3)).toBe('2027-03-27');
    for (const d of ['2027-01-31', '2027-07-01', '2027-11-30']) expect((Date.parse(untilOf(d, 3)) - Date.parse(d)) / 86_400_000).toBeLessThanOrEqual(93);
  });

  it('больничный и занятое время пропускаются, стык суток не мешает, прошедшее не предлагается', () => {
    const own = { away: [{ startsAt: iso('2026-12-20T00:00'), endsAt: iso('2026-12-21T00:00') }], shifts: [{ startsAt: iso('2026-12-22T08:00'), endsAt: iso('2026-12-23T08:00') }] };
    const plan = planOf(['2026-12-15', '2026-12-19', '2026-12-21', '2026-12-22', '2026-12-23'], { start: '08:00', end: '08:00' }, own, Date.parse(iso('2026-12-16T12:00')));
    expect(plan.map((p) => [p.date.slice(8), p.skip])).toEqual([['19', 'away'], ['21', null], ['22', 'busy'], ['23', null]]);
    expect(plan[1]).toMatchObject({ startsAt: iso('2026-12-21T08:00'), endsAt: iso('2026-12-22T08:00') });
  });
});
