import { describe, expect, it } from 'vitest';
import type { Absence } from '../../api/staff';
import type { Person, Task } from '../../api/types';
import { awayText, heldBy, whoIsAway } from './away';

const NOW = Date.parse('2026-12-26T06:00:00Z');
const person = (id: string, over: Partial<Person> = {}) => ({ id, name: `Человек ${id}`, active: true, availability: 'available', ...over }) as Person;
const absence = (personId: string, from: string, to: string, kind: Absence['kind'] = 'sick') => ({ id: `${personId}${from}`, personId, personName: `Человек ${personId}`, kind, startsAt: from, endsAt: to }) as Absence;
const task = (id: string, over: Partial<Task> = {}) => ({ id, status: 'assigned', assigneeId: 'a', serviceId: 's', quiet: false, ...over }) as Task;
const all = () => true;

describe('кто отсутствует', () => {
  it('больничный сейчас, «не на связи» и отключённый; прошлое и будущее не в счёт', () => {
    const list = whoIsAway([person('a'), person('b', { availability: 'offline' }), person('c', { active: false }), person('d'), person('e')], [
      absence('a', '2026-12-25T19:00:00Z', '2026-12-28T19:00:00Z'), absence('d', '2026-12-20T19:00:00Z', '2026-12-26T06:00:00Z'), absence('e', '2026-12-27T19:00:00Z', '2026-12-30T19:00:00Z')], NOW);
    expect(list.map((x) => x.id).sort()).toEqual(['a', 'b', 'c']);
    expect(list.find((x) => x.id === 'c')?.why).toBe('отключён');
  });
  it('записи пересеклись — видна та, что кончится позже', () => {
    const [x] = whoIsAway([person('a')], [absence('a', '2026-12-25T00:00:00Z', '2026-12-31T12:00:00Z', 'vacation'), absence('a', '2026-12-26T00:00:00Z', '2026-12-27T12:00:00Z')], NOW);
    expect(x?.why).toBe('в отпуске по 31 декабря');
  });
  it('причина не видна — только срок', () => expect(awayText(undefined, '2026-12-31T12:00:00Z')).toBe('отсутствует по 31 декабря'));
  it('без срока — просто причина', () => expect(awayText('sick', null)).toBe('на больничном'));
});

describe('заявки за отсутствующими', () => {
  const away = [{ id: 'a', name: 'А', why: 'не на связи' }, { id: 'b', name: 'Б', why: 'не на связи' }];
  it('только отданные и начатые: сданная ждёт начальника, старая — учёт', () => {
    const held = heldBy(away, [task('1'), task('2', { status: 'in_progress' }), task('3', { status: 'done' }), task('4', { quiet: true }), task('5', { assigneeId: 'z' })], all);
    expect(held).toHaveLength(1);
    expect(held[0]!.tasks.map((t) => t.id)).toEqual(['1', '2']);
  });
  it('чужую службу, где назначать нельзя, не показываем', () => {
    expect(heldBy(away, [task('1', { serviceId: 'x' })], (t) => t.serviceId !== 'x')).toEqual([]);
  });
});
