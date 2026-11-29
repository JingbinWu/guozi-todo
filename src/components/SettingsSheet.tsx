import { useEffect, useRef, useState } from 'react';
import { Download, Info, Keyboard, Monitor, Moon, Move, Sun, Upload, X } from 'lucide-react';
import { useApp } from '../store/useApp';
import { isTauri } from '../lib/api';
import type { AccentName, Density, ThemeMode } from '../lib/types';
import { ConfirmDialog } from './ConfirmDialog';

const ACCENTS: { value: AccentName; label: string; color: string }[] = [
  { value: 'mint', label: '薄荷', color: '#3FA78B' },
  { value: 'sky', label: '天空', color: '#4A8FD4' },
  { value: 'violet', label: '鸢尾', color: '#8A7CD9' },
  { value: 'amber', label: '琥珀', color: '#C9973F' },
  { value: 'coral', label: '珊瑚', color: '#D97F6A' },
  { value: 'graphite', label: '石墨', color: '#5F6F6A' },
];

const DENSITIES: { value: Density; label: string }[] = [
  { value: 'compact', label: '紧凑' },
  { value: 'normal', label: '标准' },
  { value: 'relaxed', label: '宽松' },
];

const THEMES: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
  { value: 'system', label: '跟随系统', icon: Monitor },
  { value: 'light', label: '浅色', icon: Sun },
  { value: 'dark', label: '深色', icon: Moon },
];

const MODIFIER_CODES = new Set([
  'ControlLeft',
  'ControlRight',
  'AltLeft',
  'AltRight',
  'ShiftLeft',
  'ShiftRight',
  'MetaLeft',
  'MetaRight',
]);

function comboFromEvent(event: KeyboardEvent): string | null {
  if (MODIFIER_CODES.has(event.code)) return null;
  const parts: string[] = [];
  if (event.ctrlKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  if (event.metaKey) parts.push('Win');
  if (parts.length === 0) return null;
  const code = event.code;
  const key = code.startsWith('Key')
    ? code.slice(3)
    : code.startsWith('Digit')
      ? code.slice(5)
      : code || event.key.toUpperCase();
  parts.push(key);
  return parts.join('+');
}

async function applyAlwaysOnTop(value: boolean) {
  if (!isTauri) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().setAlwaysOnTop(value);
}

async function applyAutostart(value: boolean) {
  if (!isTauri) return;
  try {
    const mod = await import('@tauri-apps/plugin-autostart');
    if (value) await mod.enable();
    else await mod.disable();
  } catch (err) {
    console.warn('开机自启设置失败', err);
  }
}

export function SettingsSheet() {
  const open = useApp((s) => s.settingsOpen);
  const openSettings = useApp((s) => s.openSettings);
  const settings = useApp((s) => s.settings);
  const patchSettings = useApp((s) => s.patchSettings);
  const exportData = useApp((s) => s.exportData);
  const importData = useApp((s) => s.importData);
  const setShortcut = useApp((s) => s.setShortcut);
  const notify = useApp((s) => s.notify);
  const resetTilePosition = useApp((s) => s.resetTilePosition);

  const fileRef = useRef<HTMLInputElement>(null);
  const [capturing, setCapturing] = useState(false);
  const [pendingImport, setPendingImport] = useState<{ name: string; payload: string } | null>(null);

  // 捕获新的快捷键；只捕获带修饰键的组合，Esc 取消
  useEffect(() => {
    if (!capturing) return;
    const onKey = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') {
        setCapturing(false);
        return;
      }
      const combo = comboFromEvent(event);
      if (!combo) {
        if (!MODIFIER_CODES.has(event.code)) notify('请至少按住 Ctrl / Alt / Shift 之一');
        return;
      }
      setCapturing(false);
      void setShortcut(combo)
        .then((actual) => notify(`快速记录快捷键：${actual}`))
        .catch((err: unknown) => notify(`设置失败：${err instanceof Error ? err.message : String(err)}`));
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [capturing, notify, setShortcut]);

  if (!open) return null;

  const handleExport = async () => {
    try {
      const path = await exportData();
      notify(`已导出到 ${path}`);
    } catch (err) {
      notify(`导出失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const payload = await file.text();
      setPendingImport({ name: file.name, payload });
    } catch (err) {
      notify(`读取文件失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const confirmImport = async () => {
    if (!pendingImport) return;
    const { payload } = pendingImport;
    setPendingImport(null);
    try {
      const count = await importData(payload);
      notify(`已还原 ${count} 条任务`);
    } catch (err) {
      notify(`导入失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return (
    <div className="sheet-mask" onClick={() => openSettings(false)}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet__grabber" />
        <div className="sheet__head">
          <div className="sheet__title">设置</div>
          <button className="icon-btn" title="关闭" onClick={() => openSettings(false)}>
            <X size={15} />
          </button>
        </div>

        <div className="sheet__body">
          <div className="sheet__card">
            <div className="sheet__group-title">外观</div>
            <div className="row-item">
              <div className="row-item__label">主题</div>
            </div>
            <div className="seg" style={{ margin: '0 18px' }}>
              {THEMES.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  className={`seg__item ${settings.theme === value ? 'seg__item--on' : ''}`}
                  onClick={() => void patchSettings({ theme: value })}
                >
                  <Icon size={12} />
                  {label}
                </button>
              ))}
            </div>

            <div className="row-item" style={{ paddingTop: 12 }}>
              <div className="row-item__label">强调色</div>
            </div>
            <div className="swatches">
              {ACCENTS.map((a) => (
                <button
                  key={a.value}
                  className={`swatch ${settings.accent === a.value ? 'swatch--on' : ''}`}
                  style={{ background: a.color }}
                  title={a.label}
                  onClick={() => void patchSettings({ accent: a.value })}
                />
              ))}
            </div>

            <div className="row-item">
              <div className="row-item__label">
                界面密度
                <div className="row-item__desc">列表行距松紧</div>
              </div>
            </div>
            <div className="seg" style={{ margin: '0 18px 4px' }}>
              {DENSITIES.map((d) => (
                <button
                  key={d.value}
                  className={`seg__item ${settings.density === d.value ? 'seg__item--on' : ''}`}
                  onClick={() => void patchSettings({ density: d.value })}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div className="sheet__card">
            <div className="sheet__group-title">桌面磁贴</div>
            <div className="row-item">
              <div className="row-item__label">
                在桌面显示待办磁贴
                <div className="row-item__desc">贴在桌面最底层，可拖动位置，单点完成、双击打开</div>
              </div>
              <button
                className={`switch ${settings.tileEnabled ? 'switch--on' : ''}`}
                onClick={() => void patchSettings({ tileEnabled: !settings.tileEnabled })}
              />
            </div>
            {settings.tileEnabled && (
              <>
                <div className="row-item">
                  <div className="row-item__label">
                    磁贴内容
                    <div className="row-item__desc">选择磁贴里显示哪些任务</div>
                  </div>
                </div>
                <div className="seg" style={{ margin: '0 18px' }}>
                  {[
                    { value: 'today' as const, label: '今天' },
                    { value: 'all' as const, label: '全部未完成' },
                  ].map((s) => (
                    <button
                      key={s.value}
                      className={`seg__item ${settings.tileSource === s.value ? 'seg__item--on' : ''}`}
                      onClick={() => void patchSettings({ tileSource: s.value })}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <div className="row-item">
                  <div className="row-item__label">
                    磁贴层级
                    <div className="row-item__desc">桌面层会被窗口盖住；置顶层始终可见</div>
                  </div>
                </div>
                <div className="seg" style={{ margin: '0 18px' }}>
                  {[
                    { value: 'desktop' as const, label: '贴在桌面' },
                    { value: 'top' as const, label: '总在最前' },
                  ].map((s) => (
                    <button
                      key={s.value}
                      className={`seg__item ${settings.tileLayer === s.value ? 'seg__item--on' : ''}`}
                      onClick={() => void patchSettings({ tileLayer: s.value })}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
                <div className="row-item">
                  <div className="row-item__label">每行磁贴数</div>
                  <div className="seg" style={{ width: 132 }}>
                    {[2, 3, 4].map((n) => (
                      <button
                        key={n}
                        className={`seg__item ${settings.tileColumns === n ? 'seg__item--on' : ''}`}
                        onClick={() => void patchSettings({ tileColumns: n })}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  className="row-item row-item--btn"
                  style={{ width: '100%' }}
                  onClick={async () => {
                    await resetTilePosition();
                    notify('磁贴已回到默认位置');
                  }}
                >
                  <Move size={14} color="var(--ink-3)" />
                  <div className="row-item__label">
                    重置磁贴位置
                    <div className="row-item__desc">回到屏幕右上角</div>
                  </div>
                </button>
              </>
            )}
          </div>

          <div className="sheet__card">
            <div className="sheet__group-title">通用</div>
            <div className="row-item">
              <div className="row-item__label">
                窗口总在最前
                <div className="row-item__desc">写东西时随时看一眼待办</div>
              </div>
              <button
                className={`switch ${settings.alwaysOnTop ? 'switch--on' : ''}`}
                onClick={() => {
                  const next = !settings.alwaysOnTop;
                  void patchSettings({ alwaysOnTop: next });
                  void applyAlwaysOnTop(next);
                }}
              />
            </div>
            <div className="row-item">
              <div className="row-item__label">
                开机自启
                <div className="row-item__desc">登录 Windows 后自动在托盘运行</div>
              </div>
              <button
                className={`switch ${settings.autostart ? 'switch--on' : ''}`}
                onClick={() => {
                  const next = !settings.autostart;
                  void patchSettings({ autostart: next });
                  void applyAutostart(next);
                }}
              />
            </div>
            <div className="row-item">
              <div className="row-item__label">
                关闭时最小化到托盘
                <div className="row-item__desc">关闭后仍可收到提醒与快捷记录；关掉则直接退出</div>
              </div>
              <button
                className={`switch ${settings.closeToTray ? 'switch--on' : ''}`}
                onClick={() => void patchSettings({ closeToTray: !settings.closeToTray })}
              />
            </div>
          </div>

          <div className="sheet__card">
            <div className="sheet__group-title">数据</div>
            <button className="row-item row-item--btn" style={{ width: '100%' }} onClick={() => void handleExport()}>
              <Download size={14} color="var(--ink-3)" />
              <div className="row-item__label">
                导出为 JSON
                <div className="row-item__desc">写到桌面，包含全部任务（含已完成）与设置</div>
              </div>
            </button>
            <button
              className="row-item row-item--btn"
              style={{ width: '100%' }}
              onClick={() => fileRef.current?.click()}
            >
              <Upload size={14} color="var(--ink-3)" />
              <div className="row-item__label">
                从 JSON 还原
                <div className="row-item__desc">选择导出文件，覆盖当前全部数据</div>
              </div>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={(event) => {
                const file = event.target.files?.[0];
                void handleImportFile(file);
                event.target.value = '';
              }}
            />
          </div>

          <div className="sheet__card">
            <div className="sheet__group-title">快捷键</div>
            <div className="row-item">
              <Keyboard size={14} color="var(--ink-3)" />
              <div className="row-item__label">
                全局快速记录
                <div className="row-item__desc">
                  {capturing ? '请按下新的组合键（Esc 取消）' : '任意界面呼出输入框'}
                </div>
              </div>
              <span className={`kbd ${capturing ? 'kbd--capturing' : ''}`}>
                {capturing ? '…' : settings.shortcut}
              </span>
              <button className="mini-btn" onClick={() => setCapturing((value) => !value)}>
                {capturing ? '取消' : '更改'}
              </button>
            </div>
            <div className="row-item">
              <Info size={14} color="var(--ink-3)" />
              <div className="row-item__label">
                果子待办 <span style={{ color: 'var(--ink-3)' }}>v0.2.0</span>
                <div className="row-item__desc">本地优先，数据只存在你的电脑上</div>
              </div>
            </div>
          </div>
        </div>

        <div style={{ height: 8 }} />
      </div>

      <ConfirmDialog
        open={!!pendingImport}
        title="覆盖当前数据？"
        description={`将用「${pendingImport?.name ?? ''}」替换现有的任务、清单、标签与设置，此操作不可撤销。`}
        confirmLabel="导入并覆盖"
        onConfirm={() => void confirmImport()}
        onCancel={() => setPendingImport(null)}
      />
    </div>
  );
}
