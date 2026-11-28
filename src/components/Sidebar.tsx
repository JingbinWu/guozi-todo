import { useState } from 'react';
import {
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Inbox,
  Plus,
  Settings2,
  X,
} from 'lucide-react';
import { useApp } from '../store/useApp';
import type { View } from '../lib/types';

const NAV: { view: View; label: string; icon: typeof Inbox }[] = [
  { view: 'today', label: '今天', icon: CalendarDays },
  { view: 'upcoming', label: '稍后', icon: CalendarClock },
  { view: 'all', label: '全部', icon: Inbox },
  { view: 'done', label: '已完成', icon: CheckCircle2 },
];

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
  const removeList = useApp((s) => s.removeList);
  const addTag = useApp((s) => s.addTag);
  const removeTag = useApp((s) => s.removeTag);
  const openSettings = useApp((s) => s.openSettings);

  const [creatingList, setCreatingList] = useState(false);
  const [listName, setListName] = useState('');
  const [creatingTag, setCreatingTag] = useState(false);
  const [tagName, setTagName] = useState('');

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
          {lists.map((l) => (
            <button
              key={l.id}
              className={`nav-item ${listId === l.id ? 'nav-item--on' : ''}`}
              onClick={() => {
                setListFilter(l.id);
                openDrawer(false);
              }}
            >
              <span className="nav-item__dot" style={{ background: l.color }} />
              {l.name}
              <span className="nav-item__count">{counts.lists[l.id] ?? 0}</span>
              <span
                className="nav-item__x"
                title="删除清单"
                onClick={(e) => {
                  e.stopPropagation();
                  void removeList(l.id);
                }}
              >
                <X size={11} />
              </span>
            </button>
          ))}
          {creatingList && (
            <div style={{ padding: '4px 6px' }}>
              <input
                autoFocus
                className="inline-input"
                placeholder="清单名称，回车创建"
                value={listName}
                onChange={(e) => setListName(e.target.value)}
                onBlur={() => {
                  setCreatingList(false);
                  setListName('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && listName.trim()) {
                    void addList(listName);
                    setListName('');
                    setCreatingList(false);
                  }
                  if (e.key === 'Escape') {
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
          {tags.map((t) => (
            <button
              key={t.id}
              className={`tag-pill ${tagId === t.id ? 'tag-pill--on' : ''}`}
              onClick={() => {
                setTagFilter(tagId === t.id ? null : t.id);
                openDrawer(false);
              }}
            >
              #{t.name}
              <span
                className="tag-pill__x"
                title="删除标签"
                onClick={(e) => {
                  e.stopPropagation();
                  void removeTag(t.id);
                }}
              >
                <X size={9} />
              </span>
            </button>
          ))}
          {tags.length === 0 && !creatingTag && <span className="detail__hint">给任务打标签，便于归类</span>}
        </div>
        {creatingTag && (
          <div style={{ padding: '0 8px 6px' }}>
            <input
              autoFocus
              className="inline-input"
              placeholder="标签名，回车创建"
              value={tagName}
              onChange={(e) => setTagName(e.target.value)}
              onBlur={() => {
                setCreatingTag(false);
                setTagName('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && tagName.trim()) {
                  void addTag(tagName);
                  setTagName('');
                  setCreatingTag(false);
                }
                if (e.key === 'Escape') {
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
    </>
  );
}
