import type { Task, View } from './types';
import { diffDays, formatMonthDay, parseDateStr, todayStr, toDateStr, weekdayCN } from './date';

export interface Section {
  key: string;
  title: string;
  tasks: Task[];
  tone?: 'danger';
}

/**
 * 已完成任务按本地日期分组。
 * completedAt 是 UTC 时间戳，不能直接 slice(0, 10)，否则东八区凌晨完成的任务会被算到前一天。
 */
export function localCompletedDay(task: Task): string | null {
  if (!task.completedAt) return null;
  const date = new Date(task.completedAt);
  return Number.isNaN(date.getTime()) ? null : toDateStr(date);
}

export function buildSections(tasks: Task[], view: View): Section[] {
  const today = todayStr();

  if (view === 'done') {
    const groups: Section[] = [
      { key: 'd0', title: '今天完成', tasks: [] },
      { key: 'd1', title: '昨天完成', tasks: [] },
      { key: 'dx', title: '更早', tasks: [] },
    ];
    for (const task of tasks) {
      const day = localCompletedDay(task);
      const delta = day ? diffDays(day, today) : 99;
      if (delta <= 0) groups[0].tasks.push(task);
      else if (delta === 1) groups[1].tasks.push(task);
      else groups[2].tasks.push(task);
    }
    return groups.filter((group) => group.tasks.length > 0);
  }

  if (view === 'today') {
    const overdue = tasks.filter((task) => task.dueDate && task.dueDate < today);
    const dueToday = tasks.filter((task) => task.dueDate === today);
    const undated = tasks.filter((task) => !task.dueDate);
    return [
      { key: 'overdue', title: '已逾期', tasks: overdue, tone: 'danger' as const },
      { key: 'today', title: '今天', tasks: dueToday },
      { key: 'undated', title: '未安排', tasks: undated },
    ].filter((section) => section.tasks.length > 0);
  }

  if (view === 'upcoming') {
    const map = new Map<string, Task[]>();
    for (const task of tasks) {
      if (!task.dueDate) continue;
      const list = map.get(task.dueDate) ?? [];
      list.push(task);
      map.set(task.dueDate, list);
    }
    return [...map.entries()]
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .map(([date, sectionTasks]) => {
        const delta = diffDays(today, date);
        const label =
          delta === 1 ? '明天' : delta < 7 ? weekdayCN(parseDateStr(date)) : formatMonthDay(date);
        return { key: date, title: label, tasks: sectionTasks };
      });
  }

  return [{ key: 'all', title: '', tasks }];
}
