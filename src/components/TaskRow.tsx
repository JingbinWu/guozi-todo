import { useEffect, useRef, useState } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Bell, CalendarDays, Check, Flag, MoreHorizontal, Trash2 } from 'lucide-react';
import type { Task } from '../lib/types';
import {
  addDays,
  dueChip,
  formatReminder,
  nextMonday,
  thisWeekend,
  todayStr,
} from '../lib/date';
import { useApp } from '../store/useApp';
import { Popover } from './Popover';
import { TaskDetail } from './TaskDetail';

const PRIO_COLOR: Record<number, string> = { 1: '#8fb4a8', 2: '#c98a3f', 3: '#c4553f' };
const PRIO_LABEL: Record<number, string> = { 1: '低', 2: '中', 3: '高' };

export function TaskRow({ task, sortable }: { task: Task; sortable: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled: !sortable,
  });

  const selected = useApp((s) => s.selectedId === task.id);
  const lists = useApp((s) => s.lists);
  const listFilter = useApp((s) => s.listId);
  const tags = useApp((s) => s.tags);
  const toggle = useApp((s) => s.toggle);
  const remove = useApp((s) => s.remove);
  const deleting = useApp((s) => s.deleting);
  const update = useApp((s) => s.update);
  const select = useApp((s) => s.select);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(task.title);
  const [menu, setMenu] = useState<{ kind: 'date' | 'more'; anchor: HTMLElement } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const commit = () => {
    const next = draft.trim();
    setEditing(false);
    if (next && next !== task.title) void update(task.id, { title: next });
    else setDraft(task.title);
  };

  const chip = dueChip(task.dueDate);
  const list = lists.find((l) => l.id === task.listId);
  const taskTags = tags.filter((t) => task.tagIds.includes(t.id));

  // 已完成视图只禁用拖拽，不能连带把内部的恢复和删除按钮标为禁用。
  const rowAttributes = { ...attributes, 'aria-disabled': undefined };
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    ...(isDragging ? { opacity: 0.5 } : {}),
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-task-id={task.id}
      className={[
        'task',
        selected ? 'task--selected' : '',
        task.status === 1 ? 'task--done' : '',
        isDragging ? 'task--dragging' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={() => select(task.id)}
      onDoubleClick={() => {
        setDraft(task.title);
        setEditing(true);
      }}
      {...rowAttributes}
      {...listeners}
      tabIndex={-1}
    >
      <button
        className={`check ${task.status === 1 ? 'check--on' : ''}`}
        title={task.status === 1 ? '标记为未完成' : '标记为完成'}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          void toggle(task.id);
        }}
      >
        <Check size={11} strokeWidth={3.2} />
      </button>

      <div className="task__body">
        {editing ? (
          <input
            ref={inputRef}
            className="task__edit"
            value={draft}
            onPointerDown={(e) => e.stopPropagation()}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === 'Enter') commit();
              if (e.key === 'Escape') {
                setEditing(false);
                setDraft(task.title);
              }
            }}
          />
        ) : (
          <div className="task__title">{task.title}</div>
        )}

        {task.note && !editing && <div className="task__note">{task.note}</div>}

        <div className="task__meta">
          {chip && (
            <span className={`chip chip--date chip--${chip.kind}`}>{chip.text}</span>
          )}
          {task.remindAt && (
            <span className="chip">
              <Bell size={9} /> {formatReminder(task.remindAt)}
            </span>
          )}
          {task.priority > 0 && (
            <span className="chip" style={{ color: PRIO_COLOR[task.priority] }}>
              <Flag size={9} /> {PRIO_LABEL[task.priority]}
            </span>
          )}
          {taskTags.map((t) => (
            <span key={t.id} className="chip chip--tag">
              {t.name}
            </span>
          ))}
          {list && !listFilter && (
            <span className="chip chip--list">
              <span className="chip__dot" style={{ background: list.color }} />
              {list.name}
            </span>
          )}
        </div>
      </div>

      <div className="task__tail">
        <button
          className="icon-btn"
          title="设置日期"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            setMenu({ kind: 'date', anchor: e.currentTarget });
          }}
        >
          <CalendarDays size={13} />
        </button>
        <button
          className="icon-btn"
          title="更多"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            setMenu({ kind: 'more', anchor: e.currentTarget });
          }}
        >
          <MoreHorizontal size={14} />
        </button>
      </div>

      {/* 删除独立于悬停菜单显示，一次点击即可删除，并可在提示中撤销。 */}
      <button
        className="icon-btn task__delete"
        title="删除任务"
        aria-label={`删除任务：${task.title}`}
        disabled={deleting}
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          void remove(task.id);
        }}
      >
        <Trash2 size={13} />
      </button>

      {menu?.kind === 'date' && (
        <Popover anchor={menu.anchor} onClose={() => setMenu(null)} width={186}>
          <div className="popover__label">截止日期</div>
          {[
            { label: '今天', value: todayStr() },
            { label: '明天', value: addDays(todayStr(), 1) },
            { label: '本周末', value: thisWeekend() },
            { label: '下周一', value: nextMonday() },
          ].map((opt) => (
            <button
              key={opt.label}
              className={`popover__item ${task.dueDate === opt.value ? 'popover__item--active' : ''}`}
              onClick={() => {
                void update(task.id, { dueDate: opt.value });
                setMenu(null);
              }}
            >
              {opt.label}
              <span style={{ marginLeft: 'auto', color: 'var(--ink-3)', fontSize: 11 }}>
                {opt.value.slice(5).replace('-', '/')}
              </span>
            </button>
          ))}
          <div className="popover__sep" />
          <div style={{ padding: '2px 4px 4px' }}>
            <input
              type="date"
              value={task.dueDate ?? ''}
              onChange={(e) => {
                void update(task.id, { dueDate: e.target.value || null });
                setMenu(null);
              }}
            />
          </div>
          {task.dueDate && (
            <button
              className="popover__item"
              style={{ color: 'var(--danger)' }}
              onClick={() => {
                void update(task.id, { dueDate: null });
                setMenu(null);
              }}
            >
              清除日期
            </button>
          )}
        </Popover>
      )}

      {menu?.kind === 'more' && (
        <Popover anchor={menu.anchor} onClose={() => setMenu(null)} width={268}>
          <TaskDetail task={task} onClose={() => setMenu(null)} />
        </Popover>
      )}
    </div>
  );
}
