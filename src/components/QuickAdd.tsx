import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useApp } from '../store/useApp';

export function QuickAdd() {
  const create = useApp((s) => s.create);
  const [value, setValue] = useState('');

  const submit = async () => {
    const text = value.trim();
    if (!text) return;
    setValue('');
    await create(text);
  };

  return (
    <div className="quickadd">
      <Plus size={14} color="var(--ink-3)" />
      <input
        id="quickadd-input"
        value={value}
        placeholder="添加任务，回车创建"
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void submit();
          }
          if (e.key === 'Escape') {
            setValue('');
            (e.target as HTMLInputElement).blur();
          }
        }}
      />
      <span className="quickadd__hint">Enter</span>
    </div>
  );
}
