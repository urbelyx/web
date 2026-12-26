import { describe, expect, it } from 'vitest';
import type { TaskOffer } from '../../api/offers';
import { dispatchBadge, dispatchText, offerText } from './dispatch';
import { min, NOW, task } from './fixtures';

const dispatch = (state: string, over: object = {}) => ({ state, waitingUntil: null, reason: null, pending: 0, ...over }) as never;
const offer = (over: Partial<TaskOffer>): TaskOffer => ({
  personId: 'p', personName: 'Тест', status: 'offered', offeredAt: min(-3), expiresAt: min(7), answeredAt: null, reason: null, comment: null, ...over,
});

describe('подбор исполнителя словами', () => {
  it('ожидание смены, предложена, очередь', () => {
    expect(dispatchText(dispatch('waiting_shift', { waitingUntil: min(60) }), NOW)).toMatch(/^ожидает начала смены, \d\d:20$/);
    expect(dispatchText(dispatch('offering', { pending: 1 }), NOW)).toBe('предложена: 1 сотруднику');
    expect(dispatchText(dispatch('queued'), NOW)).toBe('подбираем исполнителя');
    expect(dispatchText(dispatch('alerted'), NOW)).toBe('');
    expect(dispatchText(null, NOW)).toBe('');
  });
  it('бирка только у новой заявки', () => {
    expect(dispatchBadge(task({ id: 'a', dispatch: dispatch('waiting_shift') }))).toBe('Ожидает начала смены');
    expect(dispatchBadge(task({ id: 'a', status: 'assigned', dispatch: dispatch('offering') }))).toBeNull();
  });
  it('ответы исполнителей', () => {
    expect(offerText(offer({ status: 'declined', reason: 'no_parts', comment: 'нет муфты' }), NOW)).toBe('отказался: нет материалов или инструмента (нет муфты)');
    expect(offerText(offer({ expiresAt: min(-1) }), NOW)).toContain('не ответил вовремя');
    expect(offerText(offer({}), NOW)).toContain('ждём ответа');
  });
});
