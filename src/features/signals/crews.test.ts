import { describe, expect, it } from 'vitest';
import type { SignalDanger, SignalWork } from '../../api/signals';
import { crews, services } from './crews';

const work = (taskId: string, status: SignalWork['status'], serviceName = 'ЖЭУ № 1'): SignalWork => ({
  taskId, taskNumber: Number(taskId), serviceId: serviceName, serviceName, status, assigned: status !== 'new', assignee: null, away: false, startedAt: null, lastActionAt: null });
const danger = (id: string, title: string, places: string[], ...taskIds: string[]) =>
  ({ id, title, places, reports: taskIds.map((taskId) => ({ taskId })) }) as unknown as SignalDanger;
const names = (list: SignalWork[]) => list.map((w) => w.taskId);

describe('кто делает работу по сигналу', () => {
  it('одна опасность: без заголовка, сначала те, кто работает', () => {
    const [c, ...more] = crews({ state: 'open', dangers: [danger('d', 'газ', [], '1', '2', '3')], works: [work('1', 'assigned'), work('2', 'new'), work('3', 'in_progress')] });
    expect(more).toEqual([]);
    expect([c!.title, names(c!.busy), names(c!.free)]).toEqual([null, ['3', '1'], ['2']]);
  });
  it('по газу работают, а щиток забыли: это видно отдельно', () => {
    const list = crews({ state: 'accepted', dangers: [danger('a', 'газ', ['подвал'], '1'), danger('b', 'искрит', [], '2')], works: [work('1', 'in_progress'), work('2', 'new', 'Электрослужба')] });
    expect(list.map((c) => [c.title, c.busy.length, services(c.free)])).toEqual([['Газ, подвал', 1, ''], ['Искрит', 0, 'Электрослужба']]);
  });
  it('отсутствующий — первым, чтобы не спрятался под «Ещё»', () => {
    const [c] = crews({ state: 'open', dangers: [], works: [work('1', 'in_progress'), { ...work('2', 'assigned'), away: true }] });
    expect(names(c!.busy)).toEqual(['2', '1']);
  });
  it('обращения соседей без своей опасности — последними и не тревожат', () => {
    const list = crews({ state: 'open', dangers: [danger('a', 'газ', [], '1')], works: [work('1', 'assigned'), work('2', 'new')] });
    expect(list.map((c) => [c.key, c.main])).toEqual([['a', true], ['rest', false]]);
  });
  it('просрочка без опасностей; закончился или ядро прежнее — ничего', () => {
    expect(crews({ state: 'open', dangers: [], works: [work('1', 'assigned')] })).toHaveLength(1);
    expect(crews({ state: 'ended', dangers: [], works: [work('1', 'assigned')] })).toEqual([]);
    expect(crews({ state: 'open', dangers: [], works: undefined })).toEqual([]);
  });
});
