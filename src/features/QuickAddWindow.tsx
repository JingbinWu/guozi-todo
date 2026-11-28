import { useEffect, useRef, useState } from 'react';
import { CornerDownLeft, Plus } from 'lucide-react';
import { api, isTauri } from '../lib/api';
import { todayStr } from '../lib/date';

async function hideWindow() {
  if (!isTauri) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().hide();
}

export function QuickAddWindow() {
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    if (!isTauri) return;
    let dispose: (() => void) | undefined;
    (async () => {
      const { listen } = await import('@tauri-apps/api/event');
      dispose = await listen('quick:focus', () => {
        setValue('');
        inputRef.current?.focus();
      });
    })();
    return () => dispose?.();
  }, []);

  const submit = async () => {
    const title = value.trim();
    if (!title || saving) return;
    setSaving(true);
    try {
      await api.createTask({ title, dueDate: todayStr() });
      if (isTauri) {
        const { emit } = await import('@tauri-apps/api/event');
        await emit('tasks:changed');
      }
      setValue('');
      await hideWindow();
    } catch (err) {
      console.error('快速记录失败', err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="quick-shell">
      <div className="quick-card">
        <span className="quick-card__icon">
          <Plus size={16} />
        </span>
        <input
          ref={inputRef}
          value={value}
          placeholder="记一件要做的事…"
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void submit();
            }
            if (e.key === 'Escape') {
              e.preventDefault();
              void hideWindow();
            }
          }}
        />
        <span className="quick-card__list">今天</span>
        <span className="quick-card__hint">
          <CornerDownLeft size={10} style={{ verticalAlign: '-1px' }} /> 添加 · Esc 关闭
        </span>
      </div>
    </div>
  );
}
