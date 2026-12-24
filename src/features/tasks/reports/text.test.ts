import { describe, expect, it } from 'vitest';
import type { TaskReport } from '../../../api/reports';
import { acceptEffect, asksCurrentWork, clockNote } from './text';

const report = (over: Partial<TaskReport>) => ({ state: 'awaiting_review', holdReason: 'reassigned', allowed: [], photos: [], ...over }) as TaskReport;

describe('решение по отчёту', () => {
  it('исполнитель приступил — решает человек', () => {
    expect(asksCurrentWork(report({ currentWorkStarted: true }))).toBe(true);
    expect(asksCurrentWork(report({ currentWorkStarted: false }))).toBe(false);
  });
  it('«сделал другое» заявку не закрывает и выбора не требует', () => {
    const r = report({ currentWorkStarted: true, otherWork: 'Менял кран' });
    expect(asksCurrentWork(r)).toBe(false);
    expect(acceptEffect(r)).toContain('останется открытой');
  });
  it('отменённая заявка остаётся отменённой', () => {
    const r = report({ currentWorkStarted: true, holdReason: 'cancelled' });
    expect(asksCurrentWork(r)).toBe(false);
    expect(acceptEffect(r)).toContain('останется отменённой');
  });
  it('часы телефона: до пяти минут молчим', () => {
    expect(clockNote(report({ clockSkewSeconds: 299 }))).toBeNull();
    expect(clockNote(report({ clockSkewSeconds: -900 }))).toBe('Часы телефона расходятся с сервером на 15 мин.');
  });
});
