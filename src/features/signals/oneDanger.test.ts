import { describe, expect, it } from 'vitest';
import type { Signal, SignalDanger } from '../../api/signals';
import { after, doubt, keyOf, numbers, ofTask, order, others, together, type Side } from './oneDanger';

const report = (taskId: string, n: number) => ({ id: `r${n}`, taskId, taskNumber: n, source: 'call' as const, place: null, firstAt: '', at: '' });
const danger = (id: string, over: Partial<SignalDanger> = {}): SignalDanger =>
  ({ id, version: 'v1', kind: 'gas', title: 'газ', foundAt: '2026-12-25T10:00:00Z', at: '2026-12-25T10:00:00Z', places: [], reports: [report(`t-${id}`, 1)], ...over });
const signal = (id: string, dangers: SignalDanger[], acceptedBy: Signal['acceptedBy'] = null) =>
  ({ id, kind: 'emergency', state: acceptedBy ? 'accepted' : 'open', acceptedBy, dangers }) as unknown as Signal;
const side = (s: Signal, d = s.dangers![0]!): Side => ({ s, d });
const lena = { id: 'l', name: 'Лена' };

describe('с чем можно объединить', () => {
  const mine = danger('a');
  const house = new Set(['t-a', 't-b', 't-c', 't-d', 't-e']);
  it('тот же дом и вид, в соседней аварии тоже; чужой дом, другой вид и общий счёт — нет', () => {
    const list = [signal('1', [mine, danger('d', { kind: 'flood' }), danger('e', { kind: 'requests' })]), signal('2', [danger('b'), danger('c', { kind: 'reported' })]), signal('3', [danger('far')])];
    expect(others(mine, list, house).map((x) => x.d.id)).toEqual(['b', 'c']);
  });
  it('начинают с того, о чём говорит сама заявка', () => {
    expect(ofTask([mine, danger('b')], 't-b').map((d) => d.id)).toEqual(['b']);
    expect(ofTask([mine, danger('b')], 'другая')).toHaveLength(2);
  });
  it('состав изменился — это уже другой выбор', () => expect(keyOf(mine)).not.toBe(keyOf({ ...mine, version: 'v2' })));
});

describe('что останется', () => {
  it('точный вид важнее принятого сигнала, принятый важнее раннего', () => {
    const said = side(signal('1', [danger('a', { kind: 'reported', foundAt: '2026-12-25T09:00:00Z' })], lena));
    const gas = side(signal('2', [danger('b')]));
    const late = side(signal('3', [danger('c', { foundAt: '2026-12-25T11:00:00Z' })], lena));
    for (const [x, y] of [[said, gas], [gas, said]] as const) expect(order(x, y).into.d.id).toBe('b');
    for (const [x, y] of [[late, gas], [gas, late]] as const) expect(order(x, y).into.d.id).toBe('c');
  });
  it('говорит, кто ведёт дальше, чей сигнал закончится и что перейдёт вместе', () => {
    const from = side(signal('1', [danger('a'), danger('x', { kind: 'flood', title: 'топит' })], { id: 'r', name: 'Рита' }));
    expect(after({ from, into: side(signal('2', [danger('b')], lena)) })).toEqual(['Сигнал останется один, его ведёт Лена.',
      'Сигнал, который принял сотрудник Рита, закончится.', 'В ту же аварию перейдёт и другое: топит. Снимать это нужно отдельно.']);
  });
  it('места и заявки обеих', () => {
    const [a, b] = [side(signal('1', [danger('a', { places: ['подвал'], reports: [report('t', 12)] })])), side(signal('2', [danger('b', { places: ['подъезд 1'], reports: [report('q', 7)] })]))];
    expect(together({ from: a, into: b }).places).toEqual(['подъезд 1', 'подвал']);
    expect(numbers(a.d, b.d)).toBe('№7, №12');
  });
});

it('сомнение: места разные или не названы', () => {
  const at = (...places: string[]) => danger('a', { places });
  expect(doubt(at('подвал'), at('подвал', 'двор'))).toBeNull();
  expect(doubt(at('подвал'), at('подъезд 1'))).toContain('Места разные');
  expect(doubt(at('подвал'), at())).toContain('Место названо не везде');
});
