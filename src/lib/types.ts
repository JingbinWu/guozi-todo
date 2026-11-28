export type View = 'today' | 'upcoming' | 'all' | 'done';

export type ThemeMode = 'system' | 'light' | 'dark';

export type AccentName = 'mint' | 'sky' | 'violet' | 'amber' | 'coral' | 'graphite';

export type Density = 'compact' | 'normal' | 'relaxed';

export interface Task {
  id: string;
  title: string;
  note: string | null;
  listId: string | null;
  /** 本地日期 YYYY-MM-DD */
  dueDate: string | null;
  /** UTC ISO8601 */
  remindAt: string | null;
  /** 1 低 / 2 中 / 3 高 */
  priority: number;
  /** 0 未完成 / 1 已完成 */
  status: number;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  tagIds: string[];
}

export interface TaskList {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
  createdAt: string;
}

export interface Tag {
  id: string;
  name: string;
  createdAt: string;
}

export interface Settings {
  autostart: boolean;
  alwaysOnTop: boolean;
  theme: ThemeMode;
  closeToTray: boolean;
  shortcut: string;
  accent: AccentName;
  density: Density;
  tileEnabled: boolean;
  tileColumns: number;
  tileSource: 'today' | 'all';
  tileLayer: 'desktop' | 'top';
  tileX: number | null;
  tileY: number | null;
}

export interface Counts {
  today: number;
  doneToday: number;
  upcoming: number;
  all: number;
  done: number;
  lists: Record<string, number>;
}

export interface TaskFilter {
  view: View;
  listId?: string | null;
  tagId?: string | null;
  q?: string | null;
}

export interface TaskDraft {
  title: string;
  note?: string | null;
  dueDate?: string | null;
  remindAt?: string | null;
  priority?: number;
  listId?: string | null;
  tagIds?: string[];
}

export interface ReminderPayload {
  id: string;
  title: string;
  dueDate: string | null;
}
