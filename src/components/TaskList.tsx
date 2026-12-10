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
import { buildSections } from '../lib/sections';
import type { View } from '../lib/types';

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
    for (const section of sections) for (const task of section.tasks) map.set(task.id, section.key);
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
