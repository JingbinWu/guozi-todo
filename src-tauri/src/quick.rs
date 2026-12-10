use std::str::FromStr;
use std::sync::atomic::{AtomicI64, AtomicU32, Ordering};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

use crate::db;
use crate::debug::log;

const DEFAULT_SHORTCUT: &str = "Alt+Space";
const FALLBACK_SHORTCUT: &str = "Ctrl+Shift+Space";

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

fn key_label(code: &Code) -> String {
    let raw = code.to_string();
    if let Some(rest) = raw.strip_prefix("Key") {
        return rest.to_string();
    }
    if let Some(rest) = raw.strip_prefix("Digit") {
        return rest.to_string();
    }
    raw
}

/// 把快捷键格式化成界面上好读的样子（Ctrl+Alt+Space）
fn pretty(shortcut: &Shortcut) -> String {
    let mut parts: Vec<String> = Vec::new();
    if shortcut.mods.contains(Modifiers::CONTROL) {
        parts.push("Ctrl".to_string());
    }
    if shortcut.mods.contains(Modifiers::ALT) {
        parts.push("Alt".to_string());
    }
    if shortcut.mods.contains(Modifiers::SHIFT) {
        parts.push("Shift".to_string());
    }
    if shortcut.mods.contains(Modifiers::SUPER) {
        parts.push("Win".to_string());
    }
    parts.push(key_label(&shortcut.key));
    parts.join("+")
}

fn register_one(app: &AppHandle, shortcut: &Shortcut) -> Result<(), String> {
    let handle = app.clone();
    let label = pretty(shortcut);
    app.global_shortcut()
        .on_shortcut(shortcut.clone(), move |_app, _shortcut, event| {
            if event.state() == ShortcutState::Pressed {
                log(format!("hotkey {label} pressed"));
                toggle(&handle);
            }
        })
        .map_err(|err| err.to_string())
}

/// 注册设置里的快捷键；被占用时自动退到 `Ctrl+Shift+Space`。
/// 返回真正生效的组合键（已格式化）。
pub fn apply_shortcut(app: &AppHandle, spec: &str) -> Result<String, String> {
    let preferred =
        Shortcut::from_str(spec).map_err(|err| format!("无法识别的快捷键「{spec}」：{err}"))?;
    let _ = app.global_shortcut().unregister_all();

    if register_one(app, &preferred).is_ok() {
        return Ok(pretty(&preferred));
    }

    let fallback = Shortcut::from_str(FALLBACK_SHORTCUT).expect("备用快捷键应始终可解析");
    if fallback == preferred {
        return Err(format!("快捷键 {spec} 已被其他程序占用"));
    }
    if register_one(app, &fallback).is_ok() {
        return Ok(pretty(&fallback));
    }
    Err("快捷键注册失败，可能被其他程序占用".to_string())
}

/// 启动时按设置注册；如果降级了，把真实生效的组合写回设置，界面与托盘才不会说谎。
pub fn register_hotkey(app: &AppHandle) {
    let preferred = {
        let state = app.state::<db::Db>();
        let guard = state.0.lock();
        match guard {
            Ok(conn) => db::settings::load(&conn)
                .map(|settings| settings.shortcut)
                .unwrap_or_else(|_| DEFAULT_SHORTCUT.to_string()),
            Err(_) => DEFAULT_SHORTCUT.to_string(),
        }
    };

    match apply_shortcut(app, &preferred) {
        Ok(actual) => {
            log(format!("registered {actual}"));
            if actual != preferred {
                let saved = persist_shortcut(app, &actual);
                log(format!("shortcut fell back to {actual} (saved={saved:?})"));
            }
        }
        Err(err) => {
            log(format!("快捷键注册失败: {err}"));
            // 设置里的组合键无法解析/被占用时，至少保证默认快捷键可用
            if preferred != DEFAULT_SHORTCUT {
                match apply_shortcut(app, DEFAULT_SHORTCUT) {
                    Ok(actual) => {
                        log(format!("已回退默认快捷键 {actual}"));
                        let _ = persist_shortcut(app, &actual);
                    }
                    Err(err) => log(format!("默认快捷键同样不可用: {err}")),
                }
            }
        }
    }
}

fn persist_shortcut(app: &AppHandle, shortcut: &str) -> Option<()> {
    let state = app.state::<db::Db>();
    let conn = state.0.lock().ok()?;
    db::settings::save(&conn, &serde_json::json!({ "shortcut": shortcut })).ok()?;
    drop(conn);
    let _ = app.emit("settings:changed", ());
    Some(())
}

/// 从设置界面修改快捷键：成功返回最终生效的组合键。
pub fn set_shortcut(app: &AppHandle, spec: &str) -> Result<String, String> {
    let actual = apply_shortcut(app, spec)?;
    persist_shortcut(app, &actual)
        .ok_or_else(|| "快捷键已生效，但写入设置失败".to_string())?;
    Ok(actual)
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
