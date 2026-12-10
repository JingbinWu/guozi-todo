import { useRef, useState } from 'react';
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Inbox,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../store/useApp';
import type { View } from '../lib/types';
import { ConfirmDialog } from './ConfirmDialog';

const NAV: { view: View; label: string; icon: typeof Inbox }[] = [
  { view: 'today', label: '今天', icon: CalendarDays },
  { view: 'upcoming', label: '稍后', icon: CalendarClock },
  { view: 'all', label: '全部', icon: Inbox },
  { view: 'done', label: '已完成', icon: CheckCircle2 },
];

interface Editing {
  kind: 'list' | 'tag';
  id: string;
  value: string;
}

interface PendingDelete {
  kind: 'list' | 'tag';
  id: string;
  name: string;
}

export function Sidebar() {
  const open = useApp((s) => s.drawerOpen);
  const openDrawer = useApp((s) => s.openDrawer);
  const view = useApp((s) => s.view);
  const listId = useApp((s) => s.listId);
  const tagId = useApp((s) => s.tagId);
  const lists = useApp((s) => s.lists);
  const tags = useApp((s) => s.tags);
  const counts = useApp((s) => s.counts);
  const setView = useApp((s) => s.setView);
  const setListFilter = useApp((s) => s.setListFilter);
  const setTagFilter = useApp((s) => s.setTagFilter);
  const addList = useApp((s) => s.addList);
  const updateList = useApp((s) => s.updateList);
  const removeList = useApp((s) => s.removeList);
  const addTag = useApp((s) => s.addTag);
  const updateTag = useApp((s) => s.updateTag);
  const removeTag = useApp((s) => s.removeTag);
  const openSettings = useApp((s) => s.openSettings);

  const [creatingList, setCreatingList] = useState(false);
  const [listName, setListName] = useState('');
  const [creatingTag, setCreatingTag] = useState(false);
  const [tagName, setTagName] = useState('');
  const [editing, setEditing] = useState<Editing | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const cancelEdit = useRef(false);

  const commitEdit = () => {
    if (!editing) return;
    const value = editing.value.trim();
    const { kind, id } = editing;
    setEditing(null);
    if (!value) return;
    if (kind === 'list') void updateList(id, { name: value });
    else void updateTag(id, { name: value });
  };

  return (
    <>
      <div className={`overlay ${open ? 'overlay--on' : ''}`} onClick={() => openDrawer(false)} />
      <aside className={`drawer ${open ? 'drawer--on' : ''}`}>
        <div className="drawer__title">
          <span>视图</span>
          <button className="icon-btn" style={{ width: 22, height: 22 }} onClick={() => openDrawer(false)}>
            <X size={13} />
          </button>
        </div>

        <div className="drawer__section">
          {NAV.map(({ view: v, label, icon: Icon }) => (
            <button
              key={v}
              className={`nav-item ${view === v && !listId && !tagId ? 'nav-item--on' : ''}`}
              onClick={() => {
                setView(v);
                openDrawer(false);
              }}
            >
              <Icon size={14} />
              {label}
              <span className="nav-item__count">
                {v === 'today'
                  ? counts.today
                  : v === 'upcoming'
                    ? counts.upcoming
                    : v === 'done'
                      ? counts.done
                      : counts.all}
              </span>
            </button>
          ))}
        </div>

        <div className="drawer__title">
          <span>清单</span>
          <button
            className="icon-btn"
            style={{ width: 22, height: 22 }}
            title="新建清单"
            onClick={() => setCreatingList((x) => !x)}
          >
            <Plus size={13} />
          </button>
        </div>
        <div className="drawer__section" style={{ paddingTop: 0 }}>
          {lists.map((list) => {
            const active = listId === list.id;
            const isEditing = editing?.kind === 'list' && editing.id === list.id;
            return (
              <div key={list.id} className={`nav-row ${active ? 'nav-row--on' : ''}`}>
                {isEditing ? (
                  <input
                    autoFocus
                    className="inline-input row-rename"
                    value={editing.value}
                    onChange={(event) => setEditing({ ...editing, value: event.target.value })}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') event.currentTarget.blur();
                      if (event.key === 'Escape') {
                        cancelEdit.current = true;
                        setEditing(null);
                      }
                    }}
                    onBlur={() => {
                      if (cancelEdit.current) {
                        cancelEdit.current = false;
                        return;
                      }
                      commitEdit();
                    }}
                  />
                ) : (
                  <>
                    <button
                      className="nav-item nav-item--main"
                      onClick={() => {
                        setListFilter(list.id);
                        openDrawer(false);
                      }}
                    >
                      <span className="nav-item__dot" style={{ background: list.color }} />
                      <span className="nav-item__name">{list.name}</span>
                      <span className="nav-item__count">{counts.lists[list.id] ?? 0}</span>
                    </button>
                    <div className="nav-row__actions">
                      <button
                        className="row-act"
                        title="重命名"
                        onClick={() => setEditing({ kind: 'list', id: list.id, value: list.name })}
                      >
                        <Pencil size={11} />
                      </button>
                      <button
                        className="row-act row-act--danger"
                        title="删除清单"
                        onClick={() => setPendingDelete({ kind: 'list', id: list.id, name: list.name })}
                      >
                        <Trash2 size={11} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
          {creatingList && (
            <div style={{ padding: '4px 6px' }}>
              <input
                autoFocus
                className="inline-input"
                placeholder="清单名称，回车创建"
                value={listName}
                onChange={(event) => setListName(event.target.value)}
                onBlur={() => {
                  setCreatingList(false);
                  setListName('');
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && listName.trim()) {
                    void addList(listName);
                    setListName('');
                    setCreatingList(false);
                  }
                  if (event.key === 'Escape') {
                    setCreatingList(false);
                    setListName('');
                  }
                }}
              />
            </div>
          )}
        </div>

        <div className="drawer__title">
          <span>标签</span>
          <button
            className="icon-btn"
            style={{ width: 22, height: 22 }}
            title="新建标签"
            onClick={() => setCreatingTag((x) => !x)}
          >
            <Plus size={13} />
          </button>
        </div>
        <div className="tag-cloud">
          {tags.map((tag) => {
            const isEditing = editing?.kind === 'tag' && editing.id === tag.id;
            if (isEditing) {
              return (
                <input
                  key={tag.id}
                  autoFocus
                  className="inline-input row-rename row-rename--tag"
                  value={editing.value}
                  onChange={(event) => setEditing({ ...editing, value: event.target.value })}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur();
                    if (event.key === 'Escape') {
                      cancelEdit.current = true;
                      setEditing(null);
                    }
                  }}
                  onBlur={() => {
                    if (cancelEdit.current) {
                      cancelEdit.current = false;
                      return;
                    }
                    commitEdit();
                  }}
                />
              );
            }
            return (
              <div key={tag.id} className="tag-row">
                <button
                  className={`tag-pill ${tagId === tag.id ? 'tag-pill--on' : ''}`}
                  onClick={() => {
                    setTagFilter(tagId === tag.id ? null : tag.id);
                    openDrawer(false);
                  }}
                >
                  #{tag.name}
                </button>
                <div className="tag-row__actions">
                  <button
                    className="row-act"
                    title="重命名标签"
                    onClick={() => setEditing({ kind: 'tag', id: tag.id, value: tag.name })}
                  >
                    <Pencil size={10} />
                  </button>
                  <button
                    className="row-act row-act--danger"
                    title="删除标签"
                    onClick={() => setPendingDelete({ kind: 'tag', id: tag.id, name: tag.name })}
                  >
                    <X size={10} />
                  </button>
                </div>
              </div>
            );
          })}
          {tags.length === 0 && !creatingTag && <span className="detail__hint">给任务打标签，便于归类</span>}
        </div>
        {creatingTag && (
          <div style={{ padding: '0 8px 6px' }}>
            <input
              autoFocus
              className="inline-input"
              placeholder="标签名，回车创建"
              value={tagName}
              onChange={(event) => setTagName(event.target.value)}
              onBlur={() => {
                setCreatingTag(false);
                setTagName('');
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && tagName.trim()) {
                  void addTag(tagName);
                  setTagName('');
                  setCreatingTag(false);
                }
                if (event.key === 'Escape') {
                  setCreatingTag(false);
                  setTagName('');
                }
              }}
            />
          </div>
        )}

        <div className="drawer__foot">
          <button
            className="nav-item"
            onClick={() => {
              openDrawer(false);
              openSettings(true);
            }}
          >
            <Settings2 size={14} />
            设置
          </button>
        </div>
      </aside>

      <ConfirmDialog
        open={!!pendingDelete}
        title={pendingDelete?.kind === 'list' ? `删除清单「${pendingDelete.name}」？` : `删除标签「${pendingDelete?.name ?? ''}」？`}
        description={
          pendingDelete?.kind === 'list'
            ? '清单里的任务会保留，只是不再归属这个清单。'
            : '这个标签会从所有任务上移除。'
        }
        confirmLabel="删除"
        onConfirm={() => {
          if (!pendingDelete) return;
          if (pendingDelete.kind === 'list') void removeList(pendingDelete.id);
          else void removeTag(pendingDelete.id);
          setPendingDelete(null);
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </>
  );
}
