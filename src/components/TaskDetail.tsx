import { useState } from 'react';
import { Bell, Check, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../store/useApp';
import { localInputToUtc, utcToLocalInput } from '../lib/date';
import type { Task } from '../lib/types';

const PRIORITIES = [
  { value: 0, label: '无' },
  { value: 1, label: '低' },
  { value: 2, label: '中' },
  { value: 3, label: '高' },
];

export function TaskDetail({ task, onClose }: { task: Task; onClose: () => void }) {
  const lists = useApp((s) => s.lists);
  const tags = useApp((s) => s.tags);
  const update = useApp((s) => s.update);
  const remove = useApp((s) => s.remove);
  const addTag = useApp((s) => s.addTag);

  const [note, setNote] = useState(task.note ?? '');
  const [newTag, setNewTag] = useState('');

  const toggleTag = (id: string) => {
    const next = task.tagIds.includes(id)
      ? task.tagIds.filter((x) => x !== id)
      : [...task.tagIds, id];
    void update(task.id, { tagIds: next });
  };

  return (
    <div className="detail">
      <div className="detail__label">优先级</div>
      <div className="seg">
        {PRIORITIES.map((p) => (
          <button
            key={p.value}
            className={`seg__item ${task.priority === p.value ? 'seg__item--on' : ''}`}
            data-prio={p.value}
            onClick={() => void update(task.id, { priority: p.value })}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="detail__label">清单</div>
      <div className="detail__choices">
        <button
          className={`choice ${!task.listId ? 'choice--on' : ''}`}
          onClick={() => void update(task.id, { listId: null })}
        >
          <span className="choice__dot" style={{ background: 'var(--line-strong)' }} />
          无清单
          {!task.listId && <Check size={12} />}
        </button>
        {lists.map((l) => (
          <button
            key={l.id}
            className={`choice ${task.listId === l.id ? 'choice--on' : ''}`}
            onClick={() => void update(task.id, { listId: l.id })}
          >
            <span className="choice__dot" style={{ background: l.color }} />
            {l.name}
            {task.listId === l.id && <Check size={12} />}
          </button>
        ))}
      </div>

      <div className="detail__label">标签</div>
      <div className="tag-cloud" style={{ padding: '2px 0 4px' }}>
        {tags.map((t) => (
          <button
            key={t.id}
            className={`tag-pill ${task.tagIds.includes(t.id) ? 'tag-pill--on' : ''}`}
            onClick={() => toggleTag(t.id)}
          >
            #{t.name}
          </button>
        ))}
        {tags.length === 0 && <span className="detail__hint">还没有标签</span>}
      </div>
      <div className="detail__inline">
        <input
          className="inline-input"
          placeholder="新建标签后回车"
          value={newTag}
          onChange={(e) => setNewTag(e.target.value)}
          onKeyDown={async (e) => {
            if (e.key !== 'Enter' || !newTag.trim()) return;
            const tag = await addTag(newTag.trim());
            setNewTag('');
            if (tag) void update(task.id, { tagIds: [...task.tagIds, tag.id] });
          }}
        />
      </div>

      <div className="detail__label">
        <Bell size={11} /> 提醒
      </div>
      <input
        type="datetime-local"
        className="detail__datetime"
        value={utcToLocalInput(task.remindAt)}
        onChange={(e) => void update(task.id, { remindAt: localInputToUtc(e.target.value) })}
      />

      <div className="detail__label">备注</div>
      <textarea
        className="detail__textarea"
        rows={3}
        placeholder="补充说明…"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        onBlur={() => {
          if ((task.note ?? '') !== note) void update(task.id, { note: note.trim() || null });
        }}
      />

      <div className="detail__sep" />
      <button
        className="detail__danger"
        onClick={() => {
          onClose();
          void remove(task.id);
        }}
      >
        <Trash2 size={13} /> 删除任务
      </button>
      <div className="detail__foot">
        <Plus size={11} /> 创建于 {new Date(task.createdAt).toLocaleDateString('zh-CN')}
      </div>
    </div>
  );
}
