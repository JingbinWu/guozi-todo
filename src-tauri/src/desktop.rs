use std::sync::atomic::{AtomicBool, AtomicI32, AtomicI64, Ordering};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl};
use tauri::WebviewWindowBuilder;

use crate::debug::log;
use crate::models::Settings;

/// 拖动时不要每个事件都写库
static LAST_SAVE_MS: AtomicI64 = AtomicI64::new(0);
/// 拖动的最后位置（节流期间可能还有新事件，落地时以这里为准）
static LAST_X: AtomicI32 = AtomicI32::new(0);
static LAST_Y: AtomicI32 = AtomicI32::new(0);
static TRAILING_SAVE_RUNNING: AtomicBool = AtomicBool::new(false);

fn now_ms() -> i64 {
    chrono::Local::now().timestamp_millis()
}

/// 按需创建磁贴窗口。
/// 不放在 tauri.conf 里，是为了保证创建时静态资源已就绪（否则首次加载会白屏）。
fn ensure(app: &AppHandle) -> Option<tauri::WebviewWindow> {
    if let Some(window) = app.get_webview_window("desktop") {
        return Some(window);
    }
    let window = WebviewWindowBuilder::new(app, "desktop", WebviewUrl::App("desktop.html".into()))
        .title("果子待办 · 桌面磁贴")
        .inner_size(320.0, 320.0)
        .decorations(false)
        .transparent(true)
        .resizable(false)
        .skip_taskbar(true)
        .focused(false)
        .shadow(false)
        .visible(false)
        .build()
        .map_err(|err| log(format!("创建磁贴窗口失败: {err}")))
        .ok()?;
    Some(window)
}

/// 按设置显示/隐藏桌面磁贴窗口
pub fn apply(app: &AppHandle, settings: &Settings) {
    if settings.tile_enabled {
        let Some(window) = ensure(app) else {
            return;
        };
        place(&window, settings);
        let _ = window.set_skip_taskbar(true);
        if settings.tile_layer == "top" {
            // 总在最前：适合把待办钉在屏幕角落随时看
            let _ = window.set_always_on_bottom(false);
            let _ = window.set_always_on_top(true);
        } else {
            // 沉到最底层：普通窗口会盖住它，等同于“贴在桌面上”
            let _ = window.set_always_on_top(false);
            let _ = window.set_always_on_bottom(true);
        }
        let _ = window.show();
        log("desktop tiles shown");
    } else if let Some(window) = app.get_webview_window("desktop") {
        let _ = window.hide();
        log("desktop tiles hidden");
    }
}

fn place(window: &tauri::WebviewWindow, settings: &Settings) {
    if let (Some(x), Some(y)) = (settings.tile_x, settings.tile_y) {
        let _ = window.set_position(PhysicalPosition::new(x as i32, y as i32));
        return;
    }
    if let Ok(Some(monitor)) = window.current_monitor() {
        let screen = monitor.size();
        let origin = monitor.position();
        let size = window.outer_size().unwrap_or(PhysicalSize::new(320, 320));
        let x = origin.x + screen.width as i32 - size.width as i32 - 48;
        let y = origin.y + (screen.height as f64 * 0.16) as i32;
        let _ = window.set_position(PhysicalPosition::new(x, y));
    }
}

/// 记录磁贴窗口位置：拖动过程中节流写入，停止拖动后再补写一次最终位置，
/// 避免「松手太快导致最后几十像素没保存」。
pub fn save_position(app: &AppHandle, x: i32, y: i32) {
    LAST_X.store(x, Ordering::Relaxed);
    LAST_Y.store(y, Ordering::Relaxed);
    let now = now_ms();

    if now - LAST_SAVE_MS.load(Ordering::Relaxed) < 700 {
        if !TRAILING_SAVE_RUNNING.swap(true, Ordering::Relaxed) {
            let handle = app.clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(750));
                let x = LAST_X.load(Ordering::Relaxed);
                let y = LAST_Y.load(Ordering::Relaxed);
                LAST_SAVE_MS.store(now_ms(), Ordering::Relaxed);
                TRAILING_SAVE_RUNNING.store(false, Ordering::Relaxed);
                write_position(&handle, x, y);
            });
        }
        return;
    }

    LAST_SAVE_MS.store(now, Ordering::Relaxed);
    write_position(app, x, y);
}

fn write_position(app: &AppHandle, x: i32, y: i32) {
    let state = app.state::<crate::db::Db>();
    let guard = state.0.lock();
    if let Ok(conn) = guard {
        let patch = serde_json::json!({ "tileX": x, "tileY": y });
        let _ = crate::db::settings::save(&conn, &patch);
    }
}

/// 托盘里一键切换磁贴显示
pub fn toggle(app: &AppHandle) {
    let state = app.state::<crate::db::Db>();
    let updated = match state.0.lock() {
        Ok(conn) => {
            let current = crate::db::settings::load(&conn).unwrap_or_default();
            let patch = serde_json::json!({ "tileEnabled": !current.tile_enabled });
            crate::db::settings::save(&conn, &patch).ok()
        }
        Err(_) => None,
    };

    if let Some(settings) = updated {
        apply(app, &settings);
        let _ = app.emit("settings:changed", ());
    }
}
