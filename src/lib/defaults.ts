import type { Settings } from './types';

/**
 * 默认设置。必须与 Rust 侧 `models::Settings::default` 保持一致，
 * 否则浏览器预览与桌面端的初始表现会不一致。
 */
export const DEFAULT_SETTINGS: Settings = {
  autostart: false,
  alwaysOnTop: false,
  theme: 'system',
  closeToTray: true,
  shortcut: 'Alt+Space',
  accent: 'mint',
  density: 'normal',
  tileEnabled: true,
  tileColumns: 2,
  tileSource: 'today',
  tileLayer: 'desktop',
  tileX: null,
  tileY: null,
};
