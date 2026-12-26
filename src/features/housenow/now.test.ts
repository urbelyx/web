import { describe, expect, it } from 'vitest';
import type { HouseNow, HouseNowOutage, HouseNowTask } from '../../api/houseNow';
import { emptyText, others, outageText, ownerText, progress, todayText } from './now';

const NOW = new Date(2026, 11, 26, 14, 0).getTime();
const at = (min: number) => new Date(NOW + min * 60000).toISOString();
const task = (id: string, over: Partial<HouseNowTask> = {}): HouseNowTask => ({
  id, number: 1, visible: true, title: 'Нет воды', premise: null, entrance: null, serviceId: 's', serviceName: 'ЖЭУ № 1', status: 'new', assigned: false,
  assigneeName: null, away: false, startedAt: null, receivedAt: at(-60), emergency: false, emergencyConfirmed: false, ...over });
const house = (over: Partial<HouseNow> = {}): HouseNow => ({ complete: true, owner: { kind: 'own', partnerTitle: null }, outages: [], tasks: [], total: 0, today: { requests: 0, premises: 0 }, ...over });
const outage = (over: Partial<HouseNowOutage> = {}): HouseNowOutage => ({ id: 'o', resource: 'cold_water', kind: 'emergency', state: 'active', startsAt: at(-60), endsAt: at(240), overdue: false, places: [], ...over });

describe('другие заявки дома', () => {
  it('из этой же квартиры первыми, как бы её ни записали; своя заявка не считается', () => {
    const d = house({ total: 4, tasks: [task('a', { emergency: true }), task('b', { premise: '12' }), task('me', { premise: 'кв. 12' }), task('c', { premise: 'Кв 12' })] });
    const r = others(d, 'кв. 12', 'me');
    expect(r.list.map((t) => [t.id, t.sameFlat])).toEqual([['b', true], ['c', true], ['a', false]]);
    expect(r.total).toBe(3);
  });
  it('квартира не названа — ни одна не «из этой же»; своя заявка за пределом первых всё равно вычтена', () => {
    const d = house({ total: 300, tasks: [task('a'), task('b', { premise: '1' })] });
    expect(others(d, '', 'me')).toMatchObject({ total: 299, list: [{ sameFlat: false }, { sameFlat: false }] });
    expect(others(d, null).total).toBe(300);
    expect(others(house({ total: 1, tasks: [task('a')] }), null, 'quiet').total).toBe(1);
  });
});

describe('слова', () => {
  it('отключение', () => {
    expect(outageText(outage(), NOW)).toBe('Нет холодной воды, обещают к 18:00');
    expect(outageText(outage({ overdue: true, endsAt: at(-60), places: ['подъезд 2'] }), NOW)).toBe('Нет холодной воды (подъезд 2), обещали к 13:00, срок прошёл');
    expect(outageText(outage({ endsAt: null }), NOW)).toBe('Нет холодной воды, срок не назван');
    expect(outageText(outage({ state: 'planned', startsAt: at(1200), endsAt: at(1320) }), NOW)).toBe('Будет отключение: холодная вода, с 27.12 10:00 до 27.12 12:00');
    expect(outageText(outage({ state: 'unconfirmed' }), NOW)).toBe('Отключение не подтверждено: холодная вода');
  });
  it('кто работает; об отсутствующем не говорим «в работе»', () => {
    expect(progress(task('a'), NOW)).toBe('никто не назначен');
    expect(progress(task('a', { status: 'assigned', assigned: true }), NOW)).toBe('исполнитель назначен, работа не начата');
    const works = { status: 'in_progress', assigned: true, assigneeName: 'Петров А. С.', startedAt: at(-30) } as const;
    expect(progress(task('a', works), NOW)).toBe('Петров А. С., в работе с 13:30');
    expect(progress(task('a', { ...works, away: true }), NOW)).toBe('Петров А. С., работа начата 13:30');
    expect(progress(task('a', { status: 'done', assigned: true }), NOW)).toBe('работа сдана');
  });
  it('«ничего нет» только о проверенном', () => {
    expect(emptyText(house())).toBe('Других заявок и отключений в доме нет.');
    expect(emptyText(house({ outages: null }))).toBe('Других заявок в доме нет.');
    expect(emptyText(house({ outages: [outage()] }))).toBe('Других заявок в доме нет.');
    expect(emptyText(house({ complete: false }))).toContain('вам не видны');
  });
  it('обращения за сегодня и чей дом', () => {
    expect(todayText(house({ today: { requests: 7, premises: 4 } }))).toBe('Сегодня в доме 7 обращений из 4 квартир');
    expect(todayText(house({ today: { requests: 3, premises: 1 } }))).toBe('Сегодня в доме 3 обращения из 1 квартиры');
    expect(todayText(house({ today: { requests: 2, premises: 0 } }))).toBe('Сегодня в доме 2 обращения');
    expect(todayText(house({ today: { requests: 1, premises: 1 } }))).toBe('');
    expect(todayText(house({ today: null }))).toBe('');
    expect(ownerText({ kind: 'own', partnerTitle: null })).toBe('');
    expect(ownerText({ kind: 'foreign', partnerTitle: 'УК «Пример»' })).toBe('Дом другой организации: УК «Пример».');
  });
});
