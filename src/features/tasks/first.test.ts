import { describe, expect, it } from 'vitest';
import { task } from './fixtures';
import { elsewhere, firstTab, makeNames, sentBack, spoken, tabsFor, type TabKey } from './model';

describe('что человек видит первым', () => {
  const counts = (c: Partial<Record<TabKey, number>>) => (k: TabKey) => c[k] ?? 0;
  it('своя вкладка пуста — начинаем там, где есть дело: сначала авария, потом неназначенные', () => {
    const boss = (c: Partial<Record<TabKey, number>>) => firstTab(tabsFor(() => true), counts(c), false);
    expect([boss({ emg: 1, free: 3 }), boss({ done: 2, emg: 1 }), boss({}), boss({ free: 3, work: 5 })]).toEqual(['emg', 'done', 'done', 'free']);
    const master = tabsFor((p) => p === 'tasks.assign');
    expect(firstTab(master, counts({ free: 3 }), false)).toBe('free');
    // Директор: аварий и просрочки нет — видит, что в работе, а не «Заявок нет».
    expect(firstTab(tabsFor(() => false), counts({ work: 2 }), false)).toBe('work');
  });
  it('диспетчер остаётся на «Нужен человек»: новые звонки приходят туда', () => {
    expect(firstTab(tabsFor((p) => p === 'tasks.assign'), counts({ emg: 1, free: 3 }), true)).toBe('need');
  });
  it('пустая вкладка называет, где ещё ждут; то, что уже в работе, не считается', () => {
    const tabs = tabsFor((p) => p === 'tasks.assign');
    expect(elsewhere(tabs, 'need', counts({ free: 3, wrote: 1, work: 4, all: 8 }))).toEqual(['wrote', 'free']);
    expect(elsewhere(tabs, 'need', counts({ work: 4, all: 4 }))).toEqual([]);
  });
  it('слова жителя — одной строкой, без приписки бота', () => {
    expect(spoken(task({ id: 'a', description: 'Гудит в стене\nв ванной\nПодано жителем через мессенджер.' }))).toBe('Гудит в стене. в ванной');
    expect(spoken(task({ id: 'a', description: '' }))).toBe('');
  });
  it('возвращённой считаем только ту, что снова у исполнителя', () => {
    const back = (status: 'new' | 'assigned' | 'in_progress' | 'done') => sentBack(task({ id: 'a', status, returnReason: 'Не убрали' }));
    expect([back('new'), back('assigned'), back('in_progress'), back('done')]).toEqual([false, true, true, false]);
    expect(sentBack(task({ id: 'a', status: 'assigned' }))).toBe(false);
  });
  it('кого нет в справочнике (работник не видит и себя), называем по заявке', () => {
    const n = makeNames(null);
    expect([n.person('p', 'Игорь Слесарев'), n.person('p'), n.person(null), n.service('s', 'ЖЭУ-1')]).toEqual(['Игорь Слесарев', 'сотрудник', '', 'ЖЭУ-1']);
  });
});
