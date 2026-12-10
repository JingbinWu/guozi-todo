import { useEffect, useRef } from 'react';
import { Menu, Minus, Search, Settings2, X } from 'lucide-react';
import { useApp } from '../store/useApp';
import { isTauri } from '../lib/api';

async function minimizeWindow() {
  if (!isTauri) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().minimize();
}

export function TitleBar() {
  const drawerOpen = useApp((s) => s.drawerOpen);
  const openDrawer = useApp((s) => s.openDrawer);
  const settingsOpen = useApp((s) => s.settingsOpen);
  const openSettings = useApp((s) => s.openSettings);
  const searchOpen = useApp((s) => s.searchOpen);
  const openSearch = useApp((s) => s.openSearch);
  const query = useApp((s) => s.query);
  const setQuery = useApp((s) => s.setQuery);
  const refresh = useApp((s) => s.refresh);
  const closeMain = useApp((s) => s.closeMain);
  const closeToTray = useApp((s) => s.settings.closeToTray);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchOpen) inputRef.current?.focus();
  }, [searchOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const timer = window.setTimeout(() => {
      void refresh();
    }, 160);
    return () => window.clearTimeout(timer);
  }, [query, searchOpen, refresh]);

  return (
    <div className="titlebar" data-tauri-drag-region>
      <button
        className={`icon-btn ${drawerOpen ? 'icon-btn--active' : ''}`}
        title="清单与标签"
        onClick={() => openDrawer(!drawerOpen)}
      >
        <Menu size={15} />
      </button>

      {searchOpen ? (
        <div className="searchbar">
          <Search size={13} color="var(--ink-3)" />
          <input
            ref={inputRef}
            value={query}
            placeholder="搜索任务或备注…"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') openSearch(false);
            }}
          />
          <button className="icon-btn" style={{ width: 20, height: 20 }} onClick={() => openSearch(false)}>
            <X size={12} />
          </button>
        </div>
      ) : (
        <>
          <div className="titlebar__brand" data-tauri-drag-region>
            <span className="titlebar__dot" />
            <span data-tauri-drag-region>果子待办</span>
          </div>
          <div className="titlebar__spacer" data-tauri-drag-region />
          <div className="titlebar__actions">
            <button className="icon-btn" title="搜索 (Ctrl+F)" onClick={() => openSearch(true)}>
              <Search size={14} />
            </button>
            <button
              className={`icon-btn ${settingsOpen ? 'icon-btn--active' : ''}`}
              title="设置"
              onClick={() => openSettings(!settingsOpen)}
            >
              <Settings2 size={14} />
            </button>
            <button className="icon-btn" title="最小化" onClick={() => void minimizeWindow()}>
              <Minus size={14} />
            </button>
            <button
              className="icon-btn icon-btn--close"
              title={closeToTray ? '收起到托盘' : '退出果子待办'}
              onClick={() => void closeMain()}
            >
              <X size={14} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
