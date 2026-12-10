import { useEffect } from 'react';
import { CalendarClock, CalendarDays, CheckCircle2, Inbox } from 'lucide-react';
import { useApp } from './store/useApp';
import type { View } from './lib/types';
import { TitleBar } from './components/TitleBar';
import { Header } from './components/Header';
import { QuickAdd } from './components/QuickAdd';
import { TaskList } from './components/TaskList';
import { Sidebar } from './components/Sidebar';
import { SettingsSheet } from './components/SettingsSheet';
import { Toast } from './components/Toast';

const PILLS: { view: View; label: string; icon: typeof Inbox }[] = [
  { view: 'today', label: '今天', icon: CalendarDays },
  { view: 'upcoming', label: '稍后', icon: CalendarClock },
  { view: 'all', label: '全部', icon: Inbox },
  { view: 'done', label: '已完成', icon: CheckCircle2 },
];

function Footer() {
  const view = useApp((s) => s.view);
  const listId = useApp((s) => s.listId);
  const tagId = useApp((s) => s.tagId);
  const counts = useApp((s) => s.counts);
  const setView = useApp((s) => s.setView);

  const badge = (v: View) =>
    v === 'today' ? counts.today : v === 'upcoming' ? counts.upcoming : v === 'done' ? counts.done : counts.all;

  return (
    <div className="footer">
      {PILLS.map(({ view: v, label }) => (
        <button
          key={v}
          className={`pill ${view === v && !listId && !tagId ? 'pill--on' : ''}`}
          onClick={() => setView(v)}
        >
          {label}
          <span className="pill__badge">{badge(v)}</span>
        </button>
      ))}
    </div>
  );
}

export function App() {
  const init = useApp((s) => s.init);
  const ready = useApp((s) => s.ready);
  const tasks = useApp((s) => s.tasks);
  const selectedId = useApp((s) => s.selectedId);
  const select = useApp((s) => s.select);
  const toggle = useApp((s) => s.toggle);
  const remove = useApp((s) => s.remove);
  const setView = useApp((s) => s.setView);
  const openSearch = useApp((s) => s.openSearch);
  const searchOpen = useApp((s) => s.searchOpen);
  const drawerOpen = useApp((s) => s.drawerOpen);
  const openDrawer = useApp((s) => s.openDrawer);
  const settingsOpen = useApp((s) => s.settingsOpen);
  const openSettings = useApp((s) => s.openSettings);
  const refresh = useApp((s) => s.refresh);
  const reloadMeta = useApp((s) => s.reloadMeta);
  const reloadSettings = useApp((s) => s.reloadSettings);
  const notify = useApp((s) => s.notify);
  const theme = useApp((s) => s.settings.theme);
  const accent = useApp((s) => s.settings.accent);
  const density = useApp((s) => s.settings.density);
  const alwaysOnTop = useApp((s) => s.settings.alwaysOnTop);

  useEffect(() => {
    void init();
  }, [init]);

  // 主题：跟随系统时监听系统变化
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const resolved = theme === 'system' ? (mq.matches ? 'dark' : 'light') : theme;
      document.documentElement.dataset.theme = resolved;
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);

  // 强调色与密度
  useEffect(() => {
    document.documentElement.dataset.accent = accent;
    document.documentElement.dataset.density = density;
  }, [accent, density]);

  // 桌面端：窗口置顶、跨窗口刷新、提醒事件
  useEffect(() => {
    if (!ready) return;
    let disposed = false;
    const cleanups: (() => void)[] = [];

    (async () => {
      const { isTauri } = await import('./lib/api');
      if (!isTauri) return;
      const [{ getCurrentWindow }, { listen }] = await Promise.all([
        import('@tauri-apps/api/window'),
        import('@tauri-apps/api/event'),
      ]);
      if (disposed) return;

      const win = getCurrentWindow();
      await win.setAlwaysOnTop(alwaysOnTop);

      const syncTasks = () => {
        void refresh();
        void reloadMeta().catch((err) => console.error('加载清单与标签失败', err));
      };
      const unlisteners = await Promise.all([
        win.listen('tauri://focus', () => {
          syncTasks();
          void reloadSettings();
        }),
        listen('tasks:changed', syncTasks),
        listen('settings:changed', () => void reloadSettings()),
        listen<{ title: string }>('reminder:fire', (event) => {
          notify(`提醒：${event.payload.title}`);
          void refresh();
        }),
        listen('shortcut:open', syncTasks),
      ]);
      // 异步注册期间组件可能已卸载，立即释放迟到的监听器。
      if (disposed) unlisteners.forEach((fn) => fn());
      else cleanups.push(...unlisteners);
    })();

    return () => {
      disposed = true;
      cleanups.forEach((fn) => fn());
    };
  }, [ready, refresh, reloadMeta, reloadSettings, notify, alwaysOnTop]);

  // 键盘操作
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (e.key === 'Escape') {
        if (searchOpen) {
          openSearch(false);
          return;
        }
        if (settingsOpen) {
          openSettings(false);
          return;
        }
        if (drawerOpen) {
          openDrawer(false);
          return;
        }
        select(null);
        return;
      }

      if (typing) return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        openSearch(true);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && ['1', '2', '3', '4'].includes(e.key)) {
        e.preventDefault();
        const map: View[] = ['today', 'upcoming', 'all', 'done'];
        setView(map[Number(e.key) - 1]);
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (tasks.length === 0) return;
        const ids = tasks.map((t) => t.id);
        const idx = ids.indexOf(selectedId ?? '');
        const next =
          idx === -1
            ? e.key === 'ArrowDown'
              ? 0
              : ids.length - 1
            : Math.min(ids.length - 1, Math.max(0, idx + (e.key === 'ArrowDown' ? 1 : -1)));
        select(ids[next]);
        requestAnimationFrame(() => {
          document
            .querySelector(`[data-task-id="${ids[next]}"]`)
            ?.scrollIntoView({ block: 'nearest' });
        });
        return;
      }

      if (selectedId && (e.key === ' ' || e.code === 'Space')) {
        e.preventDefault();
        void toggle(selectedId);
        return;
      }

      if (selectedId && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        void remove(selectedId);
        return;
      }

      if (e.key.toLowerCase() === 'n' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        document.querySelector<HTMLInputElement>('#quickadd-input')?.focus();
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    tasks,
    selectedId,
    select,
    toggle,
    remove,
    setView,
    openSearch,
    searchOpen,
    drawerOpen,
    openDrawer,
    settingsOpen,
    openSettings,
  ]);

  return (
    <div className="app">
      <TitleBar />
      <Header />
      <QuickAdd />
      <div className="list scroll-area">
        {ready ? <TaskList /> : <div className="empty">正在打开…</div>}
      </div>
      <Footer />
      <Sidebar />
      <SettingsSheet />
      <Toast />
    </div>
  );
}
