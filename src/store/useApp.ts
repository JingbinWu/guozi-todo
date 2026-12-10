import { create } from 'zustand';
import { api } from '../lib/api';
import { DEFAULT_SETTINGS } from '../lib/defaults';
import type { Counts, Settings, Tag, Task, TaskDraft, TaskList, View } from '../lib/types';
import { addDays, todayStr } from '../lib/date';

interface ToastState {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

const EMPTY_COUNTS: Counts = { today: 0, doneToday: 0, upcoming: 0, all: 0, done: 0, lists: {} };

function messageOf(err: unknown): string {
  if (typeof err === 'string') return err;
  if (err instanceof Error) return err.message;
  return '未知错误';
}

interface AppState {
  ready: boolean;
  loading: boolean;
  deleting: boolean;
  tasks: Task[];
  lists: TaskList[];
  tags: Tag[];
  counts: Counts;
  view: View;
  listId: string | null;
  tagId: string | null;
  query: string;
  selectedId: string | null;
  settings: Settings;
  drawerOpen: boolean;
  settingsOpen: boolean;
  searchOpen: boolean;
  toast: ToastState | null;

  init: () => Promise<void>;
  refresh: () => Promise<void>;
  refreshAll: () => Promise<void>;
  reloadMeta: () => Promise<void>;
  syncSettings: () => Promise<void>;
  setView: (view: View) => void;
  setListFilter: (id: string | null) => void;
  setTagFilter: (id: string | null) => void;
  setQuery: (q: string) => void;
  select: (id: string | null) => void;
  create: (title: string, extra?: Partial<TaskDraft>) => Promise<Task | null>;
  toggle: (id: string) => Promise<void>;
  update: (id: string, patch: Record<string, unknown>) => Promise<void>;
  remove: (id: string) => Promise<void>;
  removeMany: (ids: string[]) => Promise<boolean>;
  reorder: (id: string, beforeId: string | null) => Promise<void>;
  addList: (name: string, color?: string) => Promise<void>;
  updateList: (id: string, patch: Record<string, unknown>) => Promise<void>;
  removeList: (id: string) => Promise<void>;
  addTag: (name: string) => Promise<Tag | null>;
  updateTag: (id: string, patch: Record<string, unknown>) => Promise<void>;
  removeTag: (id: string) => Promise<void>;
  patchSettings: (patch: Partial<Settings>) => Promise<void>;
  setShortcut: (shortcut: string) => Promise<string>;
  resetTilePosition: () => Promise<void>;
  openDrawer: (open: boolean) => void;
  openSettings: (open: boolean) => void;
  openSearch: (open: boolean) => void;
  notify: (message: string, actionLabel?: string, onAction?: () => void) => void;
  dismissToast: () => void;
  exportData: () => Promise<string>;
  importData: (payload: string) => Promise<number>;
  closeMain: () => Promise<void>;
}

function filterOf(state: AppState) {
  return {
    view: state.view,
    listId: state.listId,
    tagId: state.tagId,
    q: state.query.trim() || null,
  };
}

// 只允许最新筛选条件下的最新请求回写，避免旧响应覆盖新视图。
let refreshVersion = 0;

export const useApp = create<AppState>()((set, get) => ({
  ready: false,
  loading: false,
  deleting: false,
  tasks: [],
  lists: [],
  tags: [],
  counts: EMPTY_COUNTS,
  view: 'today',
  listId: null,
  tagId: null,
  query: '',
  selectedId: null,
  settings: DEFAULT_SETTINGS,
  drawerOpen: false,
  settingsOpen: false,
  searchOpen: false,
  toast: null,

  async init() {
    let lastError: unknown = null;
    // 生产包页面加载可能早于 Rust setup 完成；失败时短暂重试几次再报错
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        const [lists, tags, settings] = await Promise.all([
          api.listLists(),
          api.listTags(),
          api.getSettings(),
        ]);
        set({ lists, tags, settings: { ...DEFAULT_SETTINGS, ...settings } });
        await get().refresh();
        set({ ready: true });
        return;
      } catch (err) {
        lastError = err;
        if (attempt < 3) {
          await new Promise((resolve) => window.setTimeout(resolve, 150 * (attempt + 1)));
        }
      }
    }
    console.error('初始化失败', lastError);
    set({ ready: true });
    get().notify(`初始化失败：${messageOf(lastError)}`);
  },

  async refresh() {
    const version = ++refreshVersion;
    const filter = filterOf(get());
    const key = JSON.stringify(filter);
    const current = () => version === refreshVersion && key === JSON.stringify(filterOf(get()));
    set({ loading: true });
    try {
      const [tasks, counts] = await Promise.all([api.listTasks(filter), api.getCounts()]);
      if (!current()) return;
      set((state) => ({
        tasks,
        counts,
        selectedId: tasks.some((t) => t.id === state.selectedId) ? state.selectedId : null,
      }));
    } catch (err) {
      console.error('加载任务失败', err);
      if (current()) get().notify('加载任务失败，请重试');
    } finally {
      if (current()) set({ loading: false });
    }
  },

  async refreshAll() {
    await Promise.all([get().refresh(), get().reloadMeta()]);
  },

  async reloadMeta() {
    try {
      const [lists, tags] = await Promise.all([api.listLists(), api.listTags()]);
      set({ lists, tags });
    } catch (err) {
      console.error('加载清单/标签失败', err);
    }
  },

  async syncSettings() {
    try {
      const settings = await api.getSettings();
      set({ settings: { ...DEFAULT_SETTINGS, ...settings } });
    } catch (err) {
      console.error('同步设置失败', err);
    }
  },

  setView(view) {
    set({ view, listId: null, tagId: null, selectedId: null });
    void get().refresh();
  },

  setListFilter(listId) {
    set({ listId, tagId: null, view: 'all', selectedId: null });
    void get().refresh();
  },

  setTagFilter(tagId) {
    set({ tagId, selectedId: null });
    void get().refresh();
  },

  setQuery(query) {
    // 搜索有防抖，等待新结果期间禁止按旧列表执行批量删除。
    set({ query, loading: true });
  },

  select(selectedId) {
    set({ selectedId });
  },

  async create(title, extra) {
    const trimmed = title.trim();
    if (!trimmed) return null;
    const state = get();
    const dueByView =
      extra?.dueDate !== undefined
        ? extra.dueDate
        : state.view === 'today'
          ? todayStr()
          : state.view === 'upcoming'
            ? addDays(todayStr(), 1)
            : null;
    try {
      const task = await api.createTask({
        title: trimmed,
        dueDate: dueByView,
        listId: extra?.listId !== undefined ? extra.listId : state.listId,
        ...extra,
      });
      await get().refresh();
      return task;
    } catch (err) {
      console.error(err);
      get().notify(`添加失败：${messageOf(err)}`);
      return null;
    }
  },

  async toggle(id) {
    const task = get().tasks.find((t) => t.id === id);
    if (!task) return;
    const done = task.status !== 1;
    // 先本地更新，交互不等待磁盘
    set({
      tasks: get().tasks.map((t) => (t.id === id ? { ...t, status: done ? 1 : 0 } : t)),
    });
    try {
      await api.toggleTask(id, done);
      await get().refresh();
    } catch (err) {
      console.error(err);
      get().notify(`操作失败：${messageOf(err)}`);
      await get().refresh();
    }
  },

  async update(id, patch) {
    try {
      await api.updateTask(id, patch);
      await get().refresh();
    } catch (err) {
      console.error(err);
      get().notify(`保存失败：${messageOf(err)}`);
    }
  },

  async remove(id) {
    await get().removeMany([id]);
  },

  async removeMany(ids) {
    if (!ids.length || get().deleting) return false;
    set({ deleting: true });
    try {
      const deleted = await api.deleteTasks([...new Set(ids)]);
      await get().refresh();
      if (deleted.length) {
        get().notify(deleted.length === 1 ? '已删除' : `已删除 ${deleted.length} 项任务`, '撤销', async () => {
          try {
            await api.restoreTasks(deleted);
            await get().refresh();
            get().notify(`已恢复 ${deleted.length} 项任务`);
          } catch (err) {
            console.error(err);
            get().notify('撤销失败，请重试');
          }
        });
      }
      return true;
    } catch (err) {
      console.error(err);
      get().notify('删除失败，任务未删除');
      return false;
    } finally {
      set({ deleting: false });
    }
  },

  async reorder(id, beforeId) {
    try {
      await api.reorderTask(id, beforeId);
      await get().refresh();
    } catch (err) {
      console.error(err);
      get().notify(`排序失败：${messageOf(err)}`);
    }
  },

  async addList(name, color) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const palette = ['#4C9F8A', '#7FA6D9', '#C9A227', '#B98BC9', '#D98B7F'];
    try {
      const list = await api.createList(
        trimmed,
        color ?? palette[get().lists.length % palette.length],
      );
      await get().reloadMeta();
      get().setListFilter(list.id);
    } catch (err) {
      get().notify(`新建清单失败：${messageOf(err)}`);
    }
  },

  async updateList(id, patch) {
    try {
      await api.updateList(id, patch);
      await get().reloadMeta();
      await get().refresh();
    } catch (err) {
      get().notify(`重命名清单失败：${messageOf(err)}`);
    }
  },

  async removeList(id) {
    try {
      await api.deleteList(id);
      if (get().listId === id) set({ listId: null });
      await get().reloadMeta();
      await get().refresh();
      get().notify('清单已删除，任务已保留');
    } catch (err) {
      get().notify(`删除清单失败：${messageOf(err)}`);
    }
  },

  async addTag(name) {
    const trimmed = name.trim();
    if (!trimmed) return null;
    try {
      const tag = await api.createTag(trimmed);
      await get().reloadMeta();
      return tag;
    } catch (err) {
      get().notify(`新建标签失败：${messageOf(err)}`);
      return null;
    }
  },

  async updateTag(id, patch) {
    try {
      await api.updateTag(id, patch);
      await get().reloadMeta();
      await get().refresh();
    } catch (err) {
      get().notify(`重命名标签失败：${messageOf(err)}`);
    }
  },

  async removeTag(id) {
    try {
      await api.deleteTag(id);
      if (get().tagId === id) set({ tagId: null });
      await get().reloadMeta();
      await get().refresh();
      get().notify('标签已删除');
    } catch (err) {
      get().notify(`删除标签失败：${messageOf(err)}`);
    }
  },

  async patchSettings(patch) {
    try {
      const settings = await api.setSettings(patch);
      set({ settings: { ...get().settings, ...settings } });
    } catch (err) {
      get().notify(`设置保存失败：${messageOf(err)}`);
      await get().syncSettings();
    }
  },

  async setShortcut(shortcut) {
    const settings = await api.setShortcut(shortcut);
    set({ settings: { ...get().settings, ...settings } });
    return settings.shortcut;
  },

  async resetTilePosition() {
    try {
      const settings = await api.resetTilePosition();
      set({ settings: { ...get().settings, ...settings } });
    } catch (err) {
      get().notify(`重置失败：${messageOf(err)}`);
    }
  },

  openDrawer(open) {
    set({ drawerOpen: open });
  },

  openSettings(open) {
    set({ settingsOpen: open });
  },

  openSearch(open) {
    set({ searchOpen: open, query: open ? get().query : '' });
    if (!open) void get().refresh();
  },

  notify(message, actionLabel, onAction) {
    const id = Date.now();
    set({ toast: { id, message, actionLabel, onAction } });
    window.setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null });
    }, 5200);
  },

  dismissToast() {
    set({ toast: null });
  },

  async exportData() {
    return api.exportToFile();
  },

  async importData(payload) {
    const count = await api.importAll(payload);
    await get().refreshAll();
    await get().syncSettings();
    return count;
  },

  async closeMain() {
    try {
      await api.closeMain();
    } catch (err) {
      get().notify(`关闭失败：${messageOf(err)}`);
    }
  },
}));
