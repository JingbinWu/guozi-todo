import { describe, expect, it } from 'vitest';
import type { Task } from './types';
import { buildSections } from './sections';
import { addDays, todayStr } from './date';

function task(overrides: Partial<Task> = {}): Task {
  const now = new Date().toISOString();
  return {
    id: overrides.id ?? Math.random().toString(36).slice(2),
    title: overrides.title ?? '任务',
    note: null,
    listId: null,
    dueDate: null,
    remindAt: null,
    priority: 0,
    status: 0,
    sortOrder: 1024,
    createdAt: now,
    updatedAt: now,
    completedAt: null,
    tagIds: [],
    ...overrides,
  };
}

function localIso(hours: number, minutes: number, daysAgo = 0): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

describe('buildSections', () => {
  it('groups completed tasks by local day, not UTC day', () => {
    // 本地 00:30 完成：UTC 时间戳的日期部分在东八区会落到前一天
    const earlyToday = task({ completedAt: localIso(0, 30), status: 1 });
    const yesterday = task({ completedAt: localIso(12, 0, 1), status: 1 });
    const older = task({ completedAt: localIso(12, 0, 3), status: 1 });

    const sections = buildSections([earlyToday, yesterday, older], 'done');
    const byKey = Object.fromEntries(sections.map((section) => [section.key, section.tasks]));

    expect(byKey.d0.map((t) => t.id)).toEqual([earlyToday.id]);
    expect(byKey.d1.map((t) => t.id)).toEqual([yesterday.id]);
    expect(byKey.dx.map((t) => t.id)).toEqual([older.id]);
  });

  it('splits the today view into overdue / today / undated', () => {
    const today = todayStr();
    const overdue = task({ dueDate: addDays(today, -2) });
    const dueToday = task({ dueDate: today });
    const undated = task({ dueDate: null });

    const sections = buildSections([overdue, dueToday, undated], 'today');
    expect(sections.map((section) => section.key)).toEqual(['overdue', 'today', 'undated']);
    expect(sections[0].tone).toBe('danger');
    expect(sections[0].tasks[0].id).toBe(overdue.id);
    expect(sections[1].tasks[0].id).toBe(dueToday.id);
    expect(sections[2].tasks[0].id).toBe(undated.id);
  });

  it('keeps the upcoming view grouped and ordered by date', () => {
    const today = todayStr();
    const first = task({ dueDate: addDays(today, 2) });
    const second = task({ dueDate: addDays(today, 1) });

    const sections = buildSections([first, second], 'upcoming');
    expect(sections.map((section) => section.key)).toEqual([
      addDays(today, 1),
      addDays(today, 2),
    ]);
    expect(sections[0].title).toBe('明天');
    expect(sections[0].tasks[0].id).toBe(second.id);
  });

  it('returns a single unlabelled section for the all view', () => {
    const sections = buildSections([task(), task()], 'all');
    expect(sections).toHaveLength(1);
    expect(sections[0].key).toBe('all');
    expect(sections[0].title).toBe('');
  });
});
