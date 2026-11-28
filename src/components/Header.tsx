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
  const lists = useApp((s) => s.lists);
  const tags = useApp((s) => s.tags);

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
    : list
      ? `${counts.lists[list.id] ?? 0} 件待办`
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
      <h1 className="header__title">
        {title}
        <span className="header__count">{countText}</span>
      </h1>
      {showProgress && (
        <div className="progress" title={`今日进度 ${pct}%`}>
          <div className="progress__fill" style={{ width: `${Math.max(pct, totalToday ? 3 : 0)}%` }} />
        </div>
      )}
    </div>
  );
}
