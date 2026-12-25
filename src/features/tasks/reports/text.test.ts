import { describe, expect, it } from 'vitest';
import type { TaskReport } from '../../../api/reports';
import { acceptEffect, asksCurrentWork, clockNote, incomplete } from './text';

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
  it('неполным называем только отчёт отключённого: у остальных фото ещё дойдут', () => {
    const half = { photosUploaded: 1, photosExpected: 3 };
    expect(incomplete(report({ ...half, authorOffAt: '2026-01-01T10:00:00Z' }))).toBe('Отчёт неполный: получено 1 из 3 фото');
    expect(incomplete(report({ ...half, authorOffAt: null }))).toBeNull();
    expect(incomplete(report({ photosUploaded: 3, photosExpected: 3, authorOffAt: '2026-01-01T10:00:00Z' }))).toBeNull();
  });
  it('часы телефона: до пяти минут молчим', () => {
    expect(clockNote(report({ clockSkewSeconds: 299 }))).toBeNull();
    expect(clockNote(report({ clockSkewSeconds: -900 }))).toBe('Часы телефона расходятся с сервером на 15 мин.');
  });
});
