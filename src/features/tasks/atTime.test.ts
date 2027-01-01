import { expect, test } from 'vitest';
import { atTime, since } from './format';

const now = new Date(2027, 0, 18, 15, 0).getTime();
const at = (day: number, hour: number) => new Date(2027, 0, day, hour, 5).toISOString();

test('время с предлогом читается и сегодня, и вчера, и в другой день', () => {
  expect(atTime(at(18, 14), now)).toBe('в 14:05');
  expect(atTime(at(17, 14), now)).toBe('вчера в 14:05');
  expect(atTime(at(19, 8), now)).toBe('19.01 в 08:05');
  expect(since(at(18, 14), now)).toBe('с 14:05');
  expect(since(at(17, 14), now)).toBe('со вчера 14:05');
});
