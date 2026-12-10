import { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useApp } from '../store/useApp';
import { formatHeaderDate, todayStr } from '../lib/date';
import type { View } from '../lib/types';

const VIEW_TITLE: Record<View, string> = {
  today: '今天',
  upcoming: '稍后',
  all: '全部',
  done: '已完成',
};

export function Header() {
  const view = useApp((s) => s.view);
  const listId = useApp((s) => s.listId);
  const tagId = useApp((s) => s.tagId);
  const query = useApp((s) => s.query);
  const searchOpen = useApp((s) => s.searchOpen);
  const tasks = useApp((s) => s.tasks);
  const counts = useApp((s) => s.counts);
  const loading = useApp((s) => s.loading);
  const deleting = useApp((s) => s.deleting);
  const removeMany = useApp((s) => s.removeMany);
  const lists = useApp((s) => s.lists);
  const tags = useApp((s) => s.tags);

  const [pendingDelete, setPendingDelete] = useState<{ ids: string[]; scope: string } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [deleteFailed, setDeleteFailed] = useState(false);

  useEffect(() => {
    setDeleteFailed(false);
    if (pendingDelete) dialogRef.current?.showModal();
    else dialogRef.current?.close();
  }, [pendingDelete]);

  // 筛选变化后取消旧确认，防止将旧列表当作新列表删除。
  useEffect(() => {
    setPendingDelete(null);
  }, [view, listId, tagId, query, searchOpen]);

  const list = lists.find((l) => l.id === listId);
  const tag = tags.find((t) => t.id === tagId);

  const title = searchOpen
    ? '搜索'
    : list
      ? list.name
      : tag
        ? `# ${tag.name}`
        : VIEW_TITLE[view];

  const totalToday = counts.today + counts.doneToday;
  const pct = totalToday > 0 ? Math.round((counts.doneToday / totalToday) * 100) : 0;
  const showProgress = view === 'today' && !list && !tag && !searchOpen;

  const countText = searchOpen
    ? `${tasks.length} 条结果`
    : list || tag
      ? `${tasks.length} 件${view === 'done' ? '已完成' : '待办'}`
      : view === 'today'
        ? totalToday === 0
          ? '还没有待办'
          : counts.today > 0
            ? `还剩 ${counts.today} 件`
            : '今天都完成了'
        : view === 'upcoming'
          ? `${counts.upcoming} 件计划`
          : view === 'done'
            ? `共 ${counts.done} 件`
            : `共 ${counts.all} 件`;

  return (
    <div className="header">
      <div className="header__eyebrow">
        <span>{formatHeaderDate(todayStr())}</span>
        {!searchOpen && !list && !tag && <span>·</span>}
        {!searchOpen && !list && !tag && <span>轻装上阵</span>}
      </div>
      <div className="header__heading">
        <h1 className="header__title">
          {title}
          <span className="header__count">{countText}</span>
        </h1>
        <button
          className="header__clear"
          title={loading ? '正在刷新任务，请稍候' : `删除当前显示的 ${tasks.length} 项任务`}
          disabled={loading || deleting || tasks.length === 0}
          onClick={() => setPendingDelete({
            ids: tasks.map((task) => task.id),
            scope: searchOpen && query.trim() ? `搜索“${query.trim()}”` : title,
          })}
        >
          <Trash2 size={12} />
          清空当前
        </button>
      </div>
      <dialog
        ref={dialogRef}
        className="delete-dialog"
        aria-labelledby="delete-dialog-title"
        aria-describedby="delete-dialog-description"
        onKeyDown={(event) => event.stopPropagation()}
        onCancel={(event) => {
          if (deleting) event.preventDefault();
          else setPendingDelete(null);
        }}
        onClose={() => setPendingDelete(null)}
      >
        <h2 id="delete-dialog-title">清空当前结果？</h2>
        <p id="delete-dialog-description">
          将删除「{pendingDelete?.scope}」当前显示的 <strong>{pendingDelete?.ids.length ?? 0}</strong> 项任务。
          不在本次结果中的任务不会删除，操作后可通过提示撤销。
        </p>
        {deleteFailed && <p role="alert">删除失败，任务未删除，请重试。</p>}
        <div className="delete-dialog__actions">
          <button autoFocus disabled={deleting} onClick={() => setPendingDelete(null)}>取消</button>
          <button
            className="delete-dialog__confirm"
            disabled={deleting || !pendingDelete}
            onClick={async () => {
              if (!pendingDelete) return;
              setDeleteFailed(false);
              if (await removeMany(pendingDelete.ids)) setPendingDelete(null);
              else setDeleteFailed(true);
            }}
          >
            {deleting ? '正在删除…' : `删除 ${pendingDelete?.ids.length ?? 0} 项任务`}
          </button>
        </div>
      </dialog>
      {showProgress && (
        <div className="progress" title={`今日进度 ${pct}%`}>
          <div className="progress__fill" style={{ width: `${Math.max(pct, totalToday ? 3 : 0)}%` }} />
        </div>
      )}
    </div>
  );
}
