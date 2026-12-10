import { useMemo } from 'react';
import {
  closestCenter,
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CheckCircle2, Coffee, Sparkles } from 'lucide-react';
import { useApp } from '../store/useApp';
import { TaskRow } from './TaskRow';
import { diffDays, formatMonthDay, todayStr, weekdayCN, parseDateStr, toDateStr } from '../lib/date';
import type { Task, View } from '../lib/types';

interface Section {
  key: string;
  title: string;
  tasks: Task[];
  tone?: 'danger';
}

function buildSections(tasks: Task[], view: View): Section[] {
  const today = todayStr();

  if (view === 'done') {
    const groups: Section[] = [
      { key: 'd0', title: '今天完成', tasks: [] },
      { key: 'd1', title: '昨天完成', tasks: [] },
      { key: 'dx', title: '更早', tasks: [] },
    ];
    for (const t of tasks) {
      // 完成时间以 UTC 存储，分组需先转换为本地日期。
      const day = t.completedAt ? toDateStr(new Date(t.completedAt)) : '';
      const delta = day ? diffDays(day, today) : 99;
      if (delta <= 0) groups[0].tasks.push(t);
      else if (delta === 1) groups[1].tasks.push(t);
      else groups[2].tasks.push(t);
    }
    return groups.filter((g) => g.tasks.length > 0);
  }

  if (view === 'today') {
    const overdue = tasks.filter((t) => t.dueDate && t.dueDate < today);
    const dueToday = tasks.filter((t) => t.dueDate === today);
    const undated = tasks.filter((t) => !t.dueDate);
    return [
      { key: 'overdue', title: '已逾期', tasks: overdue, tone: 'danger' as const },
      { key: 'today', title: '今天', tasks: dueToday },
      { key: 'undated', title: '未安排', tasks: undated },
    ].filter((s) => s.tasks.length > 0);
  }

  if (view === 'upcoming') {
    const map = new Map<string, Task[]>();
    for (const t of tasks) {
      if (!t.dueDate) continue;
      const arr = map.get(t.dueDate) ?? [];
      arr.push(t);
      map.set(t.dueDate, arr);
    }
    return [...map.entries()]
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .map(([date, list]) => {
        const delta = diffDays(today, date);
        const label =
          delta === 1 ? '明天' : delta < 7 ? weekdayCN(parseDateStr(date)) : formatMonthDay(date);
        return { key: date, title: label, tasks: list };
      });
  }

  return [{ key: 'all', title: '', tasks }];
}

function EmptyState({ view }: { view: View }) {
  const copy =
    view === 'done'
      ? { icon: CheckCircle2, title: '还没有完成的任务', desc: '完成一件小事，也算前进' }
      : view === 'upcoming'
        ? { icon: Sparkles, title: '没有安排在未来', desc: '把想做的事排个日期吧' }
        : { icon: Coffee, title: '这里空空的', desc: '先记一件小事，回车即可' };
  const Icon = copy.icon;
  return (
    <div className="empty">
      <div className="empty__icon">
        <Icon size={20} />
      </div>
      <div className="empty__title">{copy.title}</div>
      <div className="empty__desc">{copy.desc}</div>
    </div>
  );
}

export function TaskList() {
  const tasks = useApp((s) => s.tasks);
  const view = useApp((s) => s.view);
  const loading = useApp((s) => s.loading);
  const reorder = useApp((s) => s.reorder);

  const sections = useMemo(() => buildSections(tasks, view), [tasks, view]);

  const sectionOf = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of sections) for (const t of s.tasks) map.set(t.id, s.key);
    return map;
  }, [sections]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = sectionOf.get(String(active.id));
    const to = sectionOf.get(String(over.id));
    if (from && from === to) void reorder(String(active.id), String(over.id));
  };

  if (tasks.length === 0 && loading) {
    return <div className="empty" role="status">正在加载任务…</div>;
  }
  if (tasks.length === 0) return <EmptyState view={view} />;

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      {sections.map((section) => (
        <div className="group" key={section.key}>
          {section.title && (
            <div className={`group__label ${section.tone === 'danger' ? 'group__label--danger' : ''}`}>
              {section.title}
              <span className="group__label-btn">{section.tasks.length}</span>
            </div>
          )}
          <SortableContext items={section.tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
            {section.tasks.map((task) => (
              <TaskRow key={task.id} task={task} sortable={view !== 'done'} />
            ))}
          </SortableContext>
        </div>
      ))}
    </DndContext>
  );
}
