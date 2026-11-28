use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_notification::NotificationExt;

use crate::db::{tasks, Db};

/// 每 30 秒检查一次到期提醒，命中后发送系统通知
pub fn spawn(app: AppHandle) {
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(8));
        loop {
            let due = {
                let state = app.state::<Db>();
                let rows = match state.0.lock() {
                    Ok(conn) => tasks::take_due_reminders(&conn).unwrap_or_default(),
                    Err(_) => Vec::new(),
                };
                rows
            };

            for (id, title) in due {
                let _ = app
                    .notification()
                    .builder()
                    .title("果子待办")
                    .body(format!("该做：{title}"))
                    .show();
                let _ = app.emit(
                    "reminder:fire",
                    serde_json::json!({ "id": id, "title": title }),
                );
            }

            std::thread::sleep(Duration::from_secs(30));
        }
    });
}
