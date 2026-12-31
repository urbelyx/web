import { describe, expect, it } from 'vitest';
import type { Signal, SignalRules } from '../../api/signals';
import { badRules, minutesText } from '../settings/ruleTexts';
import { acceptWords, alertKey, KIND, sortSignals } from './texts';

const s = (id: string, over: Partial<Signal>): Signal => ({ id, kind: 'overdue', state: 'open', openedAt: '2026-12-23T10:00:00Z',
  recipients: [{ personId: 'u', name: 'И', reason: 'chief', step: 0, notifiedAt: '2026-12-23T10:00:00Z', sentAt: null }], ...over }) as Signal;

describe('сигналы', () => {
  it('сначала непринятые, среди них авария, затем давние', () => {
    const list = [s('acc', { kind: 'emergency', state: 'accepted' }), s('new', { openedAt: '2026-12-23T11:00:00Z' }), s('old', {}), s('emg', { kind: 'emergency', openedAt: '2026-12-23T12:00:00Z' })];
    expect(sortSignals(list).map((x) => x.id)).toEqual(['emg', 'old', 'new', 'acc']);
  });
  it('ключ звука: только свой открытый, меняется при повторе', () => {
    expect(alertKey(s('a', {}), 'u')).toBe('a:2026-12-23T10:00:00Z');
    expect(alertKey(s('a', {}), 'другой')).toBeNull();
    expect(alertKey(s('a', { state: 'accepted' }), 'u')).toBeNull();
  });
});

describe('кнопка сигнала', () => {
  it('«Принять» не стоит там, где её читают как «принять работу» или «забрать заявку»', () => {
    const accepts = (Object.keys(KIND) as (keyof typeof KIND)[]).filter((k) => acceptWords(k).button.startsWith('Принять'));
    expect(accepts).toEqual(['emergency', 'overdue', 'not_taken', 'not_accepted', 'needs_manual', 'report_confirm', 'outage_check', 'unparsed']);
    expect(acceptWords('transfer_request').button).toBe('Вижу, отвечу');
  });
});

describe('порядок сигналов в настройках', () => {
  const rule = () => ({ steps: [{ afterMinutes: 0, to: ['chief' as const], anyTime: true }], repeatMinutes: 60, controlMinutes: 60 });
  const all = () => ({ ...Object.fromEntries(['emergency', 'overdue', 'notTaken', 'unclassified', 'review', 'reviewEmergency', 'notAccepted', 'needsManual', 'reportConfirm', 'reportReview', 'transferRequest', 'transferDispute', 'outageCheck', 'unparsed'].map((k) => [k, rule()])),
    reviewDigestHours: 72, reviewEmergencyDigestHours: 12, digestAt: '09:00' }) as unknown as SignalRules;
  it('ловит пустого получателя и нулевые минуты', () => {
    expect(badRules(all())).toBe('');
    const a = all(); a.overdue.steps[0]!.to = [];
    expect(badRules(a)).toContain('не выбран получатель');
    const b = all(); b.review.steps.push({ afterMinutes: 0, to: ['deputy'], anyTime: false });
    expect(badRules(b)).toContain('между ступенями');
  });
  it('минуты словами', () => expect([minutesText(15), minutesText(240), minutesText(90)]).toEqual(['15 мин', '4 ч', '90 мин']));
});
