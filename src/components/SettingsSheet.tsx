import { Download, Info, Keyboard, Monitor, Moon, Move, Sun, X } from 'lucide-react';
import { useApp } from '../store/useApp';
import { isTauri } from '../lib/api';
import type { AccentName, Density, ThemeMode } from '../lib/types';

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
  const notify = useApp((s) => s.notify);
  const resetTilePosition = useApp((s) => s.resetTilePosition);

  if (!open) return null;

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
        <div className="seg" style={{ margin: '0 18px' }}>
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
            <div className="row-item__desc">关闭后仍可收到提醒与快捷记录</div>
          </div>
          <button
            className={`switch ${settings.closeToTray ? 'switch--on' : ''}`}
            onClick={() => void patchSettings({ closeToTray: !settings.closeToTray })}
          />
        </div>

        <div className="sheet__group-title">数据</div>
        <button
          className="row-item row-item--btn"
          style={{ width: '100%' }}
          onClick={async () => {
            try {
              const path = await exportData();
              notify(`已导出：${path}`);
            } catch (err) {
              notify('导出失败');
              console.error(err);
            }
          }}
        >
          <Download size={14} color="var(--ink-3)" />
          <div className="row-item__label">
            导出为 JSON
            <div className="row-item__desc">导出完整任务与设置，保存为本地文件</div>
          </div>
        </button>

        <div className="sheet__group-title">快捷键</div>
        <div className="row-item">
          <Keyboard size={14} color="var(--ink-3)" />
          <div className="row-item__label">
            全局快速记录
            <div className="row-item__desc">任意界面呼出输入框</div>
          </div>
          <span className="kbd">{settings.shortcut}</span>
        </div>
        <div className="row-item">
          <Info size={14} color="var(--ink-3)" />
          <div className="row-item__label">
            果子待办 <span style={{ color: 'var(--ink-3)' }}>v0.1.0</span>
            <div className="row-item__desc">本地优先，数据只存在你的电脑上</div>
          </div>
        </div>

        <div style={{ height: 8 }} />
      </div>
    </div>
  );
}
