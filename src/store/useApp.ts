import { create } from 'zustand';
import { api } from '../lib/api';
import type { Counts, Settings, Tag, Task, TaskDraft, TaskList, View } from '../lib/types';
import { addDays, todayStr } from '../lib/date';

export const TASKS_CHANGED = 'tasks:changed';
export const REMINDER_FIRED = 'reminder:fire';

interface ToastState {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

const EMPTY_COUNTS: Counts = { today: 0, doneToday: 0, upcoming: 0, all: 0, done: 0, lists: {} };

const DEFAULT_SETTINGS: Settings = {
  autostart: false,
  alwaysOnTop: false,
  theme: 'system',
  closeToTray: true,
  shortcut: 'Alt+Space',
  accent: 'mint',
  density: 'normal',
  tileEnabled: false,
  tileColumns: 2,
  tileSource: 'today',
  tileLayer: 'desktop',
  tileX: null,
  tileY: null,
};

interface AppState {
  ready: boolean;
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
  reloadMeta: () => Promise<void>;
  setView: (view: View) => void;
  setListFilter: (id: string | null) => void;
  setTagFilter: (id: string | null) => void;
  setQuery: (q: string) => void;
  select: (id: string | null) => void;
  create: (title: string, extra?: Partial<TaskDraft>) => Promise<Task | null>;
  toggle: (id: string) => Promise<void>;
  update: (id: string, patch: Record<string, unknown>) => Promise<void>;
  remove: (id: string) => Promise<void>;
  reorder: (id: string, beforeId: string | null) => Promise<void>;
  addList: (name: string, color?: string) => Promise<void>;
  removeList: (id: string) => Promise<void>;
  addTag: (name: string) => Promise<Tag | null>;
  removeTag: (id: string) => Promise<void>;
  patchSettings: (patch: Partial<Settings>) => Promise<void>;
  resetTilePosition: () => Promise<void>;
  openDrawer: (open: boolean) => void;
  openSettings: (open: boolean) => void;
  openSearch: (open: boolean) => void;
  notify: (message: string, actionLabel?: string, onAction?: () => void) => void;
  dismissToast: () => void;
  exportData: () => Promise<string>;
}

function filterOf(state: AppState) {
  return {
    view: state.view,
    listId: state.listId,
    tagId: state.tagId,
    q: state.query.trim() || null,
  };
}

export const useApp = create<AppState>()((set, get) => ({
  ready: false,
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
    try {
      const [lists, tags, settings] = await Promise.all([
        api.listLists(),
        api.listTags(),
        api.getSettings(),
      ]);
      set({ lists, tags, settings: { ...DEFAULT_SETTINGS, ...settings } });
      await get().refresh();
      set({ ready: true });
    } catch (err) {
      console.error('初始化失败', err);
      set({ ready: true });
    }
  },

  async refresh() {
    const state = get();
    try {
      const [tasks, counts] = await Promise.all([api.listTasks(filterOf(state)), api.getCounts()]);
      set({ tasks, counts });
      const stillThere = tasks.some((t) => t.id === state.selectedId);
      if (!stillThere) set({ selectedId: null });
    } catch (err) {
      console.error('加载任务失败', err);
    }
  },

  async reloadMeta() {
    const [lists, tags] = await Promise.all([api.listLists(), api.listTags()]);
    set({ lists, tags });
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
    set({ query });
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
    const task = await api.createTask({
      title: trimmed,
      dueDate: dueByView,
      listId: extra?.listId !== undefined ? extra.listId : state.listId,
      ...extra,
    });
    await get().refresh();
    return task;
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
      await get().refresh();
    }
  },

  async update(id, patch) {
    try {
      await api.updateTask(id, patch);
      await get().refresh();
    } catch (err) {
      console.error(err);
    }
  },

  async remove(id) {
    const target = get().tasks.find((t) => t.id === id);
    set({ tasks: get().tasks.filter((t) => t.id !== id) });
    try {
      await api.deleteTask(id);
      await get().refresh();
      if (target) {
        get().notify('已删除', '撤销', async () => {
          await api.restoreTask(id);
          await get().refresh();
        });
      }
    } catch (err) {
      console.error(err);
      await get().refresh();
    }
  },

  async reorder(id, beforeId) {
    try {
      await api.reorderTask(id, beforeId);
      await get().refresh();
    } catch (err) {
      console.error(err);
    }
  },

  async addList(name, color) {
    const trimmed = name.trim();
    if (!trimmed) return;
    const palette = ['#4C9F8A', '#7FA6D9', '#C9A227', '#B98BC9', '#D98B7F'];
    const list = await api.createList(trimmed, color ?? palette[get().lists.length % palette.length]);
    await get().reloadMeta();
    get().setListFilter(list.id);
  },

  async removeList(id) {
    await api.deleteList(id);
    if (get().listId === id) set({ listId: null });
    await get().reloadMeta();
    await get().refresh();
  },

  async addTag(name) {
    const trimmed = name.trim();
    if (!trimmed) return null;
    const tag = await api.createTag(trimmed);
    await get().reloadMeta();
    return tag;
  },

  async removeTag(id) {
    await api.deleteTag(id);
    if (get().tagId === id) set({ tagId: null });
    await get().reloadMeta();
    await get().refresh();
  },

  async patchSettings(patch) {
    const settings = await api.setSettings(patch);
    set({ settings: { ...get().settings, ...settings } });
  },

  async resetTilePosition() {
    const settings = await api.resetTilePosition();
    set({ settings: { ...get().settings, ...settings } });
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
    return api.exportAll();
  },
}));
