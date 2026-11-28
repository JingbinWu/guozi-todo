use std::sync::atomic::{AtomicI64, AtomicU32, Ordering};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

use crate::debug::log;

/// 最近一次呼出浮窗的时间戳（毫秒），用于避免「刚显示就被失焦隐藏」
static LAST_SHOWN_MS: AtomicI64 = AtomicI64::new(0);
/// 显示后允许抢回焦点的次数（WebView 首帧会引发一次焦点抖动）
static REFOCUS_LEFT: AtomicU32 = AtomicU32::new(0);

fn now_ms() -> i64 {
    chrono::Local::now().timestamp_millis()
}

/// 失焦处理：刚显示时的焦点抖动抢回焦点，否则隐藏
pub fn on_blur(window: &tauri::Window) {
    let elapsed = now_ms() - LAST_SHOWN_MS.load(Ordering::Relaxed);
    let left = REFOCUS_LEFT.load(Ordering::Relaxed);
    if elapsed < 3500 && left > 0 {
        REFOCUS_LEFT.fetch_sub(1, Ordering::Relaxed);
        log(format!("blur after {elapsed}ms -> refocus"));
        let _ = window.set_focus();
    } else {
        log(format!("blur after {elapsed}ms -> hide"));
        let _ = window.hide();
    }
}

/// 注册全局快捷键：优先 Alt+Space，被系统占用时退到 Ctrl+Shift+Space
pub fn register_hotkey(app: &AppHandle) {
    let handle = app.clone();
    let primary = Shortcut::new(Some(Modifiers::ALT), Code::Space);
    let registered = app
        .global_shortcut()
        .on_shortcut(primary, move |_app, _shortcut, event| {
            if event.state() == ShortcutState::Pressed {
                log("hotkey Alt+Space pressed");
                toggle(&handle);
            }
        });

    match registered {
        Ok(()) => log("registered Alt+Space"),
        Err(err) => {
            log(format!("Alt+Space 注册失败: {err}，改用 Ctrl+Shift+Space"));
            let handle = app.clone();
            let fallback = Shortcut::new(Some(Modifiers::CONTROL | Modifiers::SHIFT), Code::Space);
            match app
                .global_shortcut()
                .on_shortcut(fallback, move |_app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        log("hotkey Ctrl+Shift+Space pressed");
                        toggle(&handle);
                    }
                }) {
                Ok(()) => log("registered Ctrl+Shift+Space"),
                Err(err) => log(format!("备用快捷键注册失败: {err}")),
            }
        }
    }
}

pub fn toggle(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("quick") {
        let visible = window.is_visible().unwrap_or(false);
        log(format!("toggle, visible={visible}"));
        if visible {
            let _ = window.hide();
        } else {
            show(app);
        }
    } else {
        log("快捷记录窗口不存在");
    }
}

pub fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("quick") {
        LAST_SHOWN_MS.store(now_ms(), Ordering::Relaxed);
        REFOCUS_LEFT.store(3, Ordering::Relaxed);
        position(&window);
        let shown = window.show();
        let focused = window.set_focus();
        log(format!(
            "show: show={shown:?} focus={focused:?} is_focused={:?}",
            window.is_focused()
        ));
        let _ = window.emit("quick:focus", ());

        // 首次显示时 WebView 初始化会引发几次焦点抖动，分阶段把焦点抢回来
        let handle = app.clone();
        std::thread::spawn(move || {
            for delay in [160u64, 600, 1200, 2000, 3000] {
                std::thread::sleep(std::time::Duration::from_millis(delay));
                if let Some(w) = handle.get_webview_window("quick") {
                    if w.is_visible().unwrap_or(false) && !w.is_focused().unwrap_or(false) {
                        let _ = w.set_focus();
                        log(format!("refocus at {delay}ms -> {:?}", w.is_focused()));
                    }
                } else {
                    break;
                }
            }
        });
    }
}

fn position(window: &tauri::WebviewWindow) {
    if let Ok(Some(monitor)) = window.current_monitor() {
        let screen = monitor.size();
        let origin = monitor.position();
        let size = window.outer_size().unwrap_or(PhysicalSize::new(560, 84));
        let x = origin.x + (screen.width as i32 - size.width as i32) / 2;
        let y = origin.y + (screen.height as f64 * 0.16) as i32;
        let _ = window.set_position(PhysicalPosition::new(x, y));
    }
}
