import { describe, expect, it } from 'vitest';
import { duration, flat, plural } from './format';
import { acceptOrder, firstTab, gaps, inTab, isEmergency, lastCall, makeNames, OTHER_UNIT, reasonText, sameHouse, sortTasks, tabsFor } from './model';
import { min, NOW, task } from './fixtures';

describe('вкладки', () => {
  it('«Нужен человек» — только открытые с пометкой, тихие не видны нигде', () => {
    const need = task({ id: 'a', needsAttention: true, attentionReason: 'unknown_topic', workTypeId: null });
    const quiet = task({ id: 'b', needsAttention: true, quiet: true });
    const closed = task({ id: 'c', needsAttention: true, status: 'closed' });
    expect([need, quiet, closed].filter((t) => inTab('need', t, NOW)).map((t) => t.id)).toEqual(['a']);
    expect(inTab('all', quiet, NOW)).toBe(false);
  });
  it('непринятое исправление звонка — у диспетчера, с понятной причиной', () => {
    const t = task({ id: 'a', status: 'in_progress', needsAttention: true, attentionReason: 'call_mismatch' });
    expect(inTab('need', t, NOW)).toBe(true);
    expect(reasonText(t.attentionReason)).toBe('Сверьте с записью СТЭК');
  });
  it('просрочена — срок прошёл и заявка не выполнена', () => {
    expect(inTab('late', task({ id: 'a', dueAt: min(-5) }), NOW)).toBe(true);
    expect(inTab('late', task({ id: 'b', dueAt: min(-5), status: 'done' }), NOW)).toBe(false);
  });
  it('начинаем с аварий, только если принимать нечего, а авария есть', () => {
    const from = (done: number, emg: number, tabs = tabsFor(() => true)) => firstTab(tabs, (k) => (k === 'done' ? done : k === 'emg' ? emg : 0));
    expect([from(0, 1), from(2, 1), from(0, 0), from(0, 1, ['need', 'emg'])]).toEqual(['emg', 'done', 'done', 'need']);
  });
  it('вкладки по правам', () => {
    expect(tabsFor((p) => p === 'tasks.assign')[0]).toBe('need');
    expect(tabsFor((p) => ['tasks.assign', 'tasks.confirm'].includes(p))[0]).toBe('done');
    expect(tabsFor(() => false)).not.toContain('need');
    expect(tabsFor((p) => p === 'tasks.complete')[0]).toBe('work');
    expect(tabsFor((p) => p === 'tasks.view')[0]).toBe('emg');
    // Мастер и начальник участка и назначают, и принимают: новые заявки без исполнителя им нужны так же, как диспетчеру.
    expect(tabsFor((p) => ['tasks.assign', 'tasks.confirm'].includes(p))).toContain('free');
  });
});

describe('последний звонок', () => {
  it('самый поздний из звонков; сообщения из MAX и заявки, созданные вручную, не считаются', () => {
    const call = (id: string, m: number) => task({ id, receivedAt: min(m), source: { kind: 'call', externalId: `accounting:${id}` } });
    const chat = task({ id: 'm', receivedAt: min(-1), source: { kind: 'messenger', externalId: 'max:1' } });
    expect(lastCall([call('1', -90), call('2', -20), call('3', -45), chat])).toBe(min(-20));
    expect(lastCall([chat])).toBeNull();
  });
});

describe('порядок', () => {
  it('авария, просрочка, меньше часа, остальное новые сверху', () => {
    const list = [
      task({ id: 'calm-old', receivedAt: min(-50) }),
      task({ id: 'calm-new', receivedAt: min(-5) }),
      task({ id: 'soon', dueAt: min(30) }),
      task({ id: 'late', dueAt: min(-1) }),
      task({ id: 'emg', emergencyGroup: 'g1', emergency: true }),
    ];
    expect(sortTasks(list, NOW).map((t) => t.id)).toEqual(['emg', 'late', 'soon', 'calm-new', 'calm-old']);
  });
});

describe('после «Авария устранена»', () => {
  // Пометки остаются историей; авария ли сейчас — решает ядро.
  const over = task({ id: 'over', hazard: 'gas', emergencyGroup: 'g1', emergency: false });
  it('не во вкладке «Аварии» и не впереди: дальше обычная заявка', () => {
    expect(isEmergency(over)).toBe(false);
    expect(inTab('emg', over, NOW)).toBe(false);
    expect(inTab('all', over, NOW)).toBe(true);
    expect(sortTasks([over, task({ id: 'late', dueAt: min(-1) }), task({ id: 'emg', hazard: 'gas', emergency: true })], NOW).map((t) => t.id)).toEqual(['emg', 'late', 'over']);
  });
  it('закрытая аварией не бывает', () => {
    expect(isEmergency(task({ id: 'x', emergency: true, status: 'closed' }))).toBe(false);
  });
});

describe('ещё по дому', () => {
  it('тот же дом и вид работ в пределах часа', () => {
    const a = task({ id: 'a' });
    const b = task({ id: 'b', receivedAt: min(-40) });
    const far = task({ id: 'c', receivedAt: min(-200) });
    const other = task({ id: 'd', workTypeId: 'wt-light' });
    expect(sameHouse(a, [a, b, far, other])).toBe(1);
  });
});

describe('текст', () => {
  it('длительность и числа', () => {
    expect(duration(474)).toBe('7 ч 54 мин');
    expect(duration(-70)).toBe('1 ч 10 мин');
    expect(duration(45)).toBe('45 мин');
    expect(plural(3, 'заявка', 'заявки', 'заявок')).toBe('заявки');
    expect(plural(11, 'заявка', 'заявки', 'заявок')).toBe('заявок');
    expect(plural(21, 'заявка', 'заявки', 'заявок')).toBe('заявка');
  });
});

import { shortAddress } from './list/Row';
describe('shortAddress', () => {
  it('оставляет улицу и дом', () => {
    expect(shortAddress('Участок 1, г. Учебный, ул. Учебная, д. 12')).toBe('ул. Учебная, д. 12');
    expect(shortAddress('ул. Учебная, 12')).toBe('ул. Учебная, 12');
  });
});

describe('квартира', () => {
  it('голому номеру — «кв.», готовый текст не трогаем', () => {
    expect([flat('7'), flat('12а'), flat('кв. 7'), flat('офис 2'), flat(null)]).toEqual(['кв. 7', 'кв. 12а', 'кв. 7', 'офис 2', '']);
  });
});

describe('уточнение', () => {
  const names = makeNames(null);
  const base = { title: 'Течь', workTypeTitle: 'Течь', description: 'Течёт батарея в комнате' };
  const has = (over: object) => gaps(task({ id: 'a', ...base, ...over }), names).includes('clar');
  it('описание беды — уточнение, откуда бы заявка ни пришла', () => {
    expect((['call', 'manual', 'messenger'] as const).map((kind) => has({ source: { kind, externalId: null } }))).toEqual([false, false, false]);
  });
  it('описания нет, оно повторяет вид работ или его написал помощник — уточнения нет', () => {
    expect([has({ description: null }), has({ description: ' течь ' }), has({ aiCreated: true })]).toEqual([true, true, true]);
  });
});

describe('приёмка', () => {
  it('сверху авария, затем кто ждёт дольше, без времени — в конце', () => {
    const list = [task({ id: 'c', status: 'done', doneAt: null }), task({ id: 'a', status: 'done', doneAt: min(-10) }), task({ id: 'b', status: 'done', doneAt: min(-500) }),
      task({ id: 'd', status: 'done', doneAt: min(-1), emergencyGroup: 'g', emergency: true })];
    expect(acceptOrder(list).map((t) => t.id)).toEqual(['d', 'b', 'a', 'c']);
  });
});

describe('дом чужого ЖЭУ', () => {
  it('начальник не видит чужую службу, но дом не считается бесхозным', () => {
    const names = makeNames({ services: [{ id: 's1', title: 'ЖЭУ № 1' }], people: [], workTypes: [], houseService: [{ houseId: 'h1', serviceId: 's2' }] } as never);
    expect(names.unitOfHouse('h1')).toBe(OTHER_UNIT);
    expect(names.unitOfHouse('h2')).toBeNull();
    expect(gaps(task({ id: 'a', address: { text: 'ул. Учебная, 1', houseId: 'h1' } }), names)).not.toContain('unit');
  });
});
