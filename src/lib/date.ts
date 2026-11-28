const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function todayStr(): string {
  return toDateStr(new Date());
}

export function parseDateStr(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function addDays(s: string, n: number): string {
  const d = parseDateStr(s);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

/** a 与 b 相隔的天数（b - a） */
export function diffDays(a: string, b: string): number {
  const ms = parseDateStr(b).getTime() - parseDateStr(a).getTime();
  return Math.round(ms / 86400000);
}

export function weekdayCN(d: Date): string {
  return WEEKDAYS[d.getDay()];
}

export function formatMonthDay(s: string): string {
  const d = parseDateStr(s);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function formatHeaderDate(s: string): string {
  const d = parseDateStr(s);
  return `${d.getMonth() + 1}月${d.getDate()}日 ${weekdayCN(d)}`;
}

/** 任务行上的日期文案 */
export function dueChip(
  due: string | null,
  today = todayStr(),
): { text: string; kind: 'normal' | 'today' | 'overdue' } | null {
  if (!due) return null;
  const delta = diffDays(today, due);
  if (delta < 0) return { text: delta === -1 ? '昨天' : `逾期 ${-delta} 天`, kind: 'overdue' };
  if (delta === 0) return { text: '今天', kind: 'today' };
  if (delta === 1) return { text: '明天', kind: 'normal' };
  if (delta < 7) return { text: weekdayCN(parseDateStr(due)), kind: 'normal' };
  return { text: formatMonthDay(due), kind: 'normal' };
}

export function isOverdue(due: string | null, today = todayStr()): boolean {
  return !!due && diffDays(today, due) < 0;
}

/** 本周末（周六）/ 下周一 */
export function thisWeekend(today = todayStr()): string {
  const d = parseDateStr(today);
  const delta = (6 - d.getDay() + 7) % 7;
  return addDays(today, delta === 0 ? 0 : delta);
}

export function nextMonday(today = todayStr()): string {
  const d = parseDateStr(today);
  const delta = ((1 - d.getDay() + 7) % 7) || 7;
  return addDays(today, delta);
}

/** 提醒时间格式化：把本地 datetime-local 值转为 UTC ISO */
export function localInputToUtc(value: string): string | null {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export function utcToLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

export function formatReminder(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const sameDay = toDateStr(d) === todayStr();
  const hm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  return sameDay ? `提醒 ${hm}` : `提醒 ${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
}
