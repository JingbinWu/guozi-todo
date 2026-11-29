import { describe, expect, it } from 'vitest';
import {
  addDays,
  dueChip,
  formatReminder,
  localInputToUtc,
  parseDateStr,
  todayStr,
  utcToLocalInput,
  toDateStr,
} from './date';

describe('date helpers', () => {
  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('parses local date strings without UTC drift', () => {
    const date = parseDateStr('2026-11-29');
    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(10);
    expect(date.getDate()).toBe(29);
    expect(toDateStr(date)).toBe('2026-11-29');
  });

  it('labels due dates relative to today', () => {
    const today = '2026-11-29';
    expect(dueChip(today, today)).toEqual({ text: '今天', kind: 'today' });
    expect(dueChip(addDays(today, 1), today)).toEqual({ text: '明天', kind: 'normal' });
    expect(dueChip(addDays(today, -1), today)).toEqual({ text: '昨天', kind: 'overdue' });
    expect(dueChip(addDays(today, -3), today)).toEqual({ text: '逾期 3 天', kind: 'overdue' });
    expect(dueChip(addDays(today, 3), today)?.kind).toBe('normal');
    expect(dueChip(null, today)).toBeNull();
  });

  it('round-trips datetime-local values through UTC', () => {
    const local = '2026-11-29T10:30';
    const iso = localInputToUtc(local);
    expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(utcToLocalInput(iso)).toBe(local);
    expect(localInputToUtc('')).toBeNull();
    expect(utcToLocalInput(null)).toBe('');
  });

  it('formats reminders in local time', () => {
    const local = `${todayStr()}T10:30`;
    const iso = localInputToUtc(local)!;
    expect(formatReminder(iso)).toBe('提醒 10:30');
    expect(formatReminder(null)).toBe('');
  });

  it('todayStr is a plain local date', () => {
    expect(todayStr()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
