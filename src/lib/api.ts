import { invoke } from '@tauri-apps/api/core';
import type {
  Counts,
  Settings,
  Tag,
  Task,
  TaskDraft,
  TaskFilter,
  TaskList,
} from './types';
import { addDays, toDateStr, todayStr } from './date';
import { DEFAULT_SETTINGS } from './defaults';

export const isTauri =
  typeof window !== 'undefined' && '__TAURI_INTERNALS__' in (window as unknown as Record<string, unknown>);

/* =========================================================================
   真实后端（Tauri）
   ========================================================================= */

const real = {
  listTasks: (filter: TaskFilter) => invoke<Task[]>('list_tasks', { filter }),
  getCounts: () => invoke<Counts>('get_counts'),
  createTask: (draft: TaskDraft) => invoke<Task>('create_task', { draft }),
  updateTask: (id: string, patch: Record<string, unknown>) =>
    invoke<Task>('update_task', { id, patch }),
  toggleTask: (id: string, done: boolean) => invoke<Task>('toggle_task', { id, done }),
  deleteTask: (id: string) => invoke<void>('delete_task', { id }),
  restoreTask: (id: string) => invoke<void>('restore_task', { id }),
  deleteTasks: (ids: string[]) => invoke<string[]>('delete_tasks', { ids }),
  restoreTasks: (ids: string[]) => invoke<void>('restore_tasks', { ids }),
  reorderTask: (id: string, beforeId: string | null) =>
    invoke<void>('reorder_task', { id, beforeId }),
  listLists: () => invoke<TaskList[]>('list_lists'),
  createList: (name: string, color: string) => invoke<TaskList>('create_list', { name, color }),
  updateList: (id: string, patch: Record<string, unknown>) =>
    invoke<TaskList>('update_list', { id, patch }),
  deleteList: (id: string) => invoke<void>('delete_list', { id }),
  listTags: () => invoke<Tag[]>('list_tags'),
  createTag: (name: string) => invoke<Tag>('create_tag', { name }),
  updateTag: (id: string, patch: Record<string, unknown>) =>
    invoke<Tag>('update_tag', { id, patch }),
  deleteTag: (id: string) => invoke<void>('delete_tag', { id }),
  getSettings: () => invoke<Settings>('get_settings'),
  setSettings: (patch: Partial<Settings>) => invoke<Settings>('set_settings', { patch }),
  setShortcut: (shortcut: string) => invoke<Settings>('set_shortcut', { shortcut }),
  resetTilePosition: () => invoke<Settings>('reset_tile_position'),
  resizeDesktop: (width: number, height: number) =>
    invoke<void>('resize_desktop', { width, height }),
  openMain: () => invoke<void>('open_main'),
  closeMain: () => invoke<void>('close_main'),
  exportToFile: () => invoke<string>('export_to_file'),
  importAll: (payload: string) => invoke<number>('import_all', { payload }),
};

/* =========================================================================
   浏览器预览用的内存后端（pnpm dev 直接看界面时使用）
   ========================================================================= */

const STORE_KEY = 'guozi.preview.v1';

interface MockDb {
  tasks: (Task & { deletedAt?: string | null })[];
  lists: TaskList[];
  tags: Tag[];
  settings: Settings;
}

function uid(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `id-${Math.random().toString(36).slice(2)}${Date.now()}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

const LIST_COLORS = ['#4C9F8A', '#7FA6D9', '#C9A227', '#B98BC9', '#D98B7F'];

function seed(): MockDb {
  const t = todayStr();
  const work: TaskList = { id: uid(), name: '工作', color: '#4C9F8A', sortOrder: 1024, createdAt: nowIso() };
  const life: TaskList = { id: uid(), name: '生活', color: '#7FA6D9', sortOrder: 2048, createdAt: nowIso() };
  const study: TaskList = { id: uid(), name: '学习', color: '#C9A227', sortOrder: 3072, createdAt: nowIso() };
  const important: Tag = { id: uid(), name: '重要', createdAt: nowIso() };
  const quick: Tag = { id: uid(), name: '5分钟', createdAt: nowIso() };

  const mk = (n: number, title: string, extra: Partial<Task> = {}): Task => ({
    id: uid(),
    title,
    note: null,
    listId: null,
    dueDate: null,
    remindAt: null,
    priority: 0,
    status: 0,
    sortOrder: n * 1024,
    createdAt: nowIso(),
    updatedAt: nowIso(),
    completedAt: null,
    tagIds: [],
    ...extra,
  });

  const tasks: Task[] = [
    mk(1, '整理本周项目进度，同步给团队', { listId: work.id, dueDate: t, priority: 3, tagIds: [important.id], note: '重点说明延期风险与下周计划' }),
    mk(2, '回复设计评审的 3 条意见', { listId: work.id, dueDate: t, priority: 2 }),
    mk(3, '预约周四下午的体检', { listId: life.id, dueDate: addDays(t, -1), priority: 1 }),
    mk(4, '买牛奶和鸡蛋', { listId: life.id, dueDate: t, tagIds: [quick.id] }),
    mk(5, '读完《深度工作》第三章', { listId: study.id, dueDate: addDays(t, 1) }),
    mk(6, '给爸妈打个电话', { listId: life.id, dueDate: addDays(t, 2) }),
    mk(7, '整理书架，把旧书挂到二手平台', { listId: life.id, tagIds: [quick.id] }),
    mk(8, '写周报', { listId: work.id, dueDate: t, status: 1, completedAt: nowIso() }),
  ];

  return {
    tasks,
    lists: [work, life, study],
    tags: [important, quick],
    settings: { ...DEFAULT_SETTINGS },
  };
}

let db: MockDb | null = null;

function load(): MockDb {
  if (db) return db;
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MockDb;
      parsed.settings = { ...DEFAULT_SETTINGS, ...parsed.settings };
      db = parsed;
      return db;
    }
  } catch {
    /* 忽略损坏的预览数据 */
  }
  db = seed();
  persist();
  return db;
}

function persist() {
  if (!db) return;
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(db));
  } catch {
    /* 忽略配额错误 */
  }
}

function sortTasks(list: Task[], view: string): Task[] {
  const copy = [...list];
  if (view === 'done') {
    copy.sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));
    return copy;
  }
  copy.sort((a, b) => {
    if (!a.dueDate && b.dueDate) return 1;
    if (a.dueDate && !b.dueDate) return -1;
    if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
    return a.sortOrder - b.sortOrder;
  });
  return copy;
}

function mockCounts(d: MockDb): Counts {
  const t = todayStr();
  const visible = d.tasks.filter((x) => !x.deletedAt);
  const active = visible.filter((x) => x.status === 0);
  const lists: Record<string, number> = {};
  for (const l of d.lists) lists[l.id] = active.filter((x) => x.listId === l.id).length;
  return {
    today: active.filter((x) => !x.dueDate || x.dueDate <= t).length,
    doneToday: visible.filter((x) => x.status === 1 && x.completedAt && toDateStr(new Date(x.completedAt)) === t).length,
    upcoming: active.filter((x) => !!x.dueDate && x.dueDate > t).length,
    all: active.length,
    done: visible.filter((x) => x.status === 1).length,
    lists,
  };
}

const mock = {
  async listTasks(filter: TaskFilter): Promise<Task[]> {
    const d = load();
    const t = todayStr();
    let rows = d.tasks.filter((x) => !x.deletedAt && (filter.view === 'done' ? x.status === 1 : x.status === 0));
    if (filter.view === 'today') rows = rows.filter((x) => !x.dueDate || x.dueDate <= t);
    if (filter.view === 'upcoming') rows = rows.filter((x) => !!x.dueDate && x.dueDate > t);
    if (filter.listId) rows = rows.filter((x) => x.listId === filter.listId);
    if (filter.tagId) rows = rows.filter((x) => x.tagIds.includes(filter.tagId!));
    if (filter.q) {
      const q = filter.q.toLowerCase();
      rows = rows.filter(
        (x) => x.title.toLowerCase().includes(q) || (x.note ?? '').toLowerCase().includes(q),
      );
    }
    return sortTasks(rows, filter.view);
  },

  async getCounts(): Promise<Counts> {
    return mockCounts(load());
  },

  async createTask(draft: TaskDraft): Promise<Task> {
    const d = load();
    const sameScope = d.tasks.filter(
      (x) => !x.deletedAt && x.status === 0 && (x.listId ?? null) === (draft.listId ?? null),
    );
    const maxOrder = sameScope.reduce((m, x) => Math.max(m, x.sortOrder), 0);
    const task: Task = {
      id: uid(),
      title: draft.title,
      note: draft.note ?? null,
      listId: draft.listId ?? null,
      dueDate: draft.dueDate ?? null,
      remindAt: draft.remindAt ?? null,
      priority: draft.priority ?? 0,
      status: 0,
      sortOrder: maxOrder + 1024,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      completedAt: null,
      tagIds: draft.tagIds ?? [],
    };
    d.tasks.unshift(task);
    persist();
    return task;
  },

  async updateTask(id: string, patch: Record<string, unknown>): Promise<Task> {
    const d = load();
    const task = d.tasks.find((x) => x.id === id);
    if (!task) throw new Error('任务不存在');
    for (const [k, v] of Object.entries(patch)) {
      switch (k) {
        case 'title':
          task.title = String(v);
          break;
        case 'note':
          task.note = (v as string | null) ?? null;
          break;
        case 'listId':
          task.listId = (v as string | null) ?? null;
          break;
        case 'dueDate':
          task.dueDate = (v as string | null) ?? null;
          break;
        case 'remindAt':
          task.remindAt = (v as string | null) ?? null;
          break;
        case 'priority':
          task.priority = Number(v);
          break;
        case 'tagIds':
          task.tagIds = (v as string[]) ?? [];
          break;
        default:
          break;
      }
    }
    task.updatedAt = nowIso();
    persist();
    return task;
  },

  async toggleTask(id: string, done: boolean): Promise<Task> {
    const d = load();
    const task = d.tasks.find((x) => x.id === id);
    if (!task) throw new Error('任务不存在');
    task.status = done ? 1 : 0;
    task.completedAt = done ? nowIso() : null;
    task.updatedAt = nowIso();
    persist();
    return task;
  },

  async deleteTask(id: string): Promise<void> {
    const d = load();
    const task = d.tasks.find((x) => x.id === id);
    if (task) task.deletedAt = task.updatedAt = nowIso();
    persist();
  },

  async restoreTask(id: string): Promise<void> {
    const task = load().tasks.find((x) => x.id === id);
    if (task) {
      task.deletedAt = null;
      task.updatedAt = nowIso();
      persist();
    }
  },

  // 预览与桌面端采用相同的软删除、批量撤销语义。
  async deleteTasks(ids: string[]): Promise<string[]> {
    const wanted = new Set(ids);
    const deleted: string[] = [];
    const ts = nowIso();
    for (const task of load().tasks) {
      if (wanted.has(task.id) && !task.deletedAt) {
        task.deletedAt = task.updatedAt = ts;
        deleted.push(task.id);
      }
    }
    persist();
    return deleted;
  },

  async restoreTasks(ids: string[]): Promise<void> {
    const wanted = new Set(ids);
    for (const task of load().tasks) {
      if (wanted.has(task.id) && task.deletedAt) {
        task.deletedAt = null;
        task.updatedAt = nowIso();
      }
    }
    persist();
  },

  async reorderTask(id: string, beforeId: string | null): Promise<void> {
    const d = load();
    const task = d.tasks.find((x) => x.id === id);
    if (!task) return;
    const siblings = d.tasks
      .filter((x) => !x.deletedAt && x.id !== id && x.status === task.status && (x.listId ?? null) === (task.listId ?? null))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = beforeId ? siblings.findIndex((x) => x.id === beforeId) : siblings.length;
    const prev = idx > 0 ? siblings[idx - 1].sortOrder : 0;
    const next = idx >= 0 && idx < siblings.length ? siblings[idx].sortOrder : prev + 2048;
    task.sortOrder = (prev + next) / 2;
    persist();
  },

  async listLists(): Promise<TaskList[]> {
    return [...load().lists].sort((a, b) => a.sortOrder - b.sortOrder);
  },

  async createList(name: string, color: string): Promise<TaskList> {
    const d = load();
    const list: TaskList = {
      id: uid(),
      name,
      color: color || LIST_COLORS[d.lists.length % LIST_COLORS.length],
      sortOrder: (d.lists.length + 1) * 1024,
      createdAt: nowIso(),
    };
    d.lists.push(list);
    persist();
    return list;
  },

  async updateList(id: string, patch: Record<string, unknown>): Promise<TaskList> {
    const d = load();
    const list = d.lists.find((x) => x.id === id);
    if (!list) throw new Error('清单不存在');
    if (typeof patch.name === 'string') {
      const name = patch.name.trim();
      if (name) list.name = name;
    }
    if (typeof patch.color === 'string') list.color = patch.color;
    persist();
    return list;
  },

  async deleteList(id: string): Promise<void> {
    const d = load();
    d.lists = d.lists.filter((x) => x.id !== id);
    d.tasks.forEach((t) => {
      if (t.listId === id) t.listId = null;
    });
    persist();
  },

  async listTags(): Promise<Tag[]> {
    return [...load().tags].sort((a, b) => a.name.localeCompare(b.name));
  },

  async createTag(name: string): Promise<Tag> {
    const d = load();
    const existing = d.tags.find((x) => x.name === name);
    if (existing) return existing;
    const tag: Tag = { id: uid(), name, createdAt: nowIso() };
    d.tags.push(tag);
    persist();
    return tag;
  },

  async updateTag(id: string, patch: Record<string, unknown>): Promise<Tag> {
    const d = load();
    const tag = d.tags.find((x) => x.id === id);
    if (!tag) throw new Error('标签不存在');
    if (typeof patch.name === 'string') {
      const name = patch.name.trim().replace(/^#/, '');
      if (!name) throw new Error('标签名不能为空');
      if (d.tags.some((x) => x.id !== id && x.name === name)) throw new Error('已存在同名标签');
      tag.name = name;
    }
    persist();
    return tag;
  },

  async deleteTag(id: string): Promise<void> {
    const d = load();
    d.tags = d.tags.filter((x) => x.id !== id);
    d.tasks.forEach((t) => {
      t.tagIds = t.tagIds.filter((x) => x !== id);
    });
    persist();
  },

  async getSettings(): Promise<Settings> {
    return { ...load().settings };
  },

  async setSettings(patch: Partial<Settings>): Promise<Settings> {
    const d = load();
    d.settings = { ...d.settings, ...patch };
    persist();
    return d.settings;
  },

  async setShortcut(shortcut: string): Promise<Settings> {
    if (!/^[A-Za-z0-9+]+$/.test(shortcut) || !shortcut.includes('+')) {
      throw new Error('快捷键格式不正确');
    }
    const d = load();
    d.settings = { ...d.settings, shortcut };
    persist();
    return d.settings;
  },

  async resetTilePosition(): Promise<Settings> {
    const d = load();
    d.settings.tileX = null;
    d.settings.tileY = null;
    persist();
    return { ...d.settings };
  },

  async resizeDesktop(): Promise<void> {
    /* 浏览器预览里没有真实窗口 */
  },

  async openMain(): Promise<void> {
    /* 浏览器预览里没有主窗口 */
  },

  async closeMain(): Promise<void> {
    /* 浏览器预览里没有真实窗口 */
  },

  async exportToFile(): Promise<string> {
    const d = load();
    const payload = {
      app: 'guozi',
      version: 2,
      exportedAt: nowIso(),
      lists: d.lists,
      tags: d.tags,
      tasks: d.tasks.filter((task) => !task.deletedAt).map(({ deletedAt, ...task }) => task),
      settings: d.settings,
    };
    const text = JSON.stringify(payload, null, 2);
    if (typeof document !== 'undefined' && typeof URL !== 'undefined' && 'download' in document.createElement('a')) {
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = '果子待办-导出-预览.json';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      return '果子待办-导出-预览.json（浏览器预览）';
    }
    return '内存预览数据（未下载）';
  },

  async importAll(payload: string): Promise<number> {
    let parsed: { app?: string; tasks?: Task[]; lists?: TaskList[]; tags?: Tag[]; settings?: Settings };
    try {
      parsed = JSON.parse(payload);
    } catch {
      throw new Error('文件不是有效的 JSON');
    }
    if (parsed.app && parsed.app !== 'guozi' && parsed.app !== 'qingdaiban') {
      throw new Error('这不是果子待办的导出文件');
    }
    db = {
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      lists: Array.isArray(parsed.lists) ? parsed.lists : [],
      tags: Array.isArray(parsed.tags) ? parsed.tags : [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
    };
    persist();
    return db.tasks.length;
  },
};

export type Api = typeof real;

export const api: Api = isTauri ? real : (mock as unknown as Api);
