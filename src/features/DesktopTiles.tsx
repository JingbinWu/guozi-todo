import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { api, isTauri } from '../lib/api';
import type { Settings, Task, TaskList } from '../lib/types';
import { dueChip } from '../lib/date';

const TILE_W = 132;
const TILE_H = 68;
const GAP = 10;
const PAD = 12;
const HEAD = 30;
const MAX_H = 720;

export function DesktopTiles() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [lists, setLists] = useState<TaskList[]>([]);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [hover, setHover] = useState(false);

  const loadVersion = useRef(0);
  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    try {
      const [s, l] = await Promise.all([api.getSettings(), api.listLists()]);
      const t = await api.listTasks({ view: s.tileSource === 'all' ? 'all' : 'today' });
      // 设置和任务必须来自同一轮加载，忽略迟到的旧响应。
      if (version !== loadVersion.current) return;
      setSettings(s);
      setLists(l);
      setTasks(t);
    } catch (err) {
      console.error('刷新磁贴失败', err);
    }
  }, []);

  useEffect(() => {
    void load();
    if (!isTauri) return;
    let disposed = false;
    const cleanups: (() => void)[] = [];
    (async () => {
      const { listen } = await import('@tauri-apps/api/event');
      const unlisteners = await Promise.all([
        listen('tasks:changed', () => void load()),
        listen('settings:changed', () => void load()),
      ]);
      if (disposed) unlisteners.forEach((fn) => fn());
      else cleanups.push(...unlisteners);
    })();
    return () => {
      disposed = true;
      loadVersion.current++;
      cleanups.forEach((fn) => fn());
    };
  }, [load]);

  const cols = Math.min(Math.max(settings?.tileColumns ?? 2, 1), 4);
  const rows = Math.max(1, Math.ceil(tasks.length / cols));
  const width = cols * TILE_W + (cols - 1) * GAP + PAD * 2;
  const height = Math.min(HEAD + rows * TILE_H + (rows - 1) * GAP + PAD * 2, MAX_H);

  useEffect(() => {
    if (!settings || !isTauri) return;
    void api.resizeDesktop(width, height);
  }, [settings, width, height]);

  const complete = (task: Task) => {
    if (leaving) return;
    setLeaving(task.id);
    window.setTimeout(() => {
      void api.toggleTask(task.id, true).then(() => {
        setLeaving(null);
        void load();
      }).catch((err) => {
        setLeaving(null);
        console.error('完成磁贴任务失败', err);
      });
    }, 200);
  };

  const colorOf = (task: Task) =>
    lists.find((l) => l.id === task.listId)?.color ?? 'var(--accent)';

  if (!settings) return null;

  return (
    <div className="dt" style={{ width }} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <div className="dt__head" data-tauri-drag-region>
        <span className="dt__title" data-tauri-drag-region>
          {settings.tileSource === 'all' ? '全部待办' : '今天'}
          <span className="dt__count"> · {tasks.length}</span>
        </span>
        <div className={`dt__actions ${hover ? 'dt__actions--on' : ''}`}>
          <button className="dt__btn" title="打开主窗口" onClick={() => void api.openMain()}>
            <Plus size={11} />
          </button>
          <button
            className="dt__btn"
            title="隐藏磁贴"
            onClick={() => void api.setSettings({ tileEnabled: false })}
          >
            <X size={11} />
          </button>
        </div>
      </div>

      {tasks.length === 0 ? (
        <button className="dt__empty" onClick={() => void api.openMain()}>
          今天空着，点这里添加
        </button>
      ) : (
        <div
          className="dt__grid"
          style={{
            gridTemplateColumns: `repeat(${cols}, ${TILE_W}px)`,
            maxHeight: height - HEAD - PAD * 2,
          }}
        >
          {tasks.map((task) => {
            const chip = dueChip(task.dueDate);
            const list = lists.find((l) => l.id === task.listId);
            return (
              <div
                key={task.id}
                className={`tile ${leaving === task.id ? 'tile--done' : ''}`}
                role="button"
                tabIndex={0}
                onClick={() => complete(task)}
                onDoubleClick={() => void api.openMain()}
                title={`${task.title}\n单击完成 · 双击打开`}
              >
                <span className="tile__bar" style={{ background: colorOf(task) }} />
                <span className="tile__title">{task.title}</span>
                <span className="tile__meta">
                  {chip && <span className={`tile__chip tile__chip--${chip.kind}`}>{chip.text}</span>}
                  {list && <span className="tile__list">{list.name}</span>}
                </span>
                <span className="tile__check">
                  <Check size={10} strokeWidth={3} />
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
