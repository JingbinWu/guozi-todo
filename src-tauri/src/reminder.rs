use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_notification::NotificationExt;

use crate::db::{tasks, Db};
use crate::debug::log;

/// 每 30 秒检查一次到期提醒。
/// 顺序很重要：**先发通知，成功后才写 reminded_at**，
/// 通知被系统拦截或发送失败时下一轮会重试，而不是永久丢掉。
pub fn spawn(app: AppHandle) {
    std::thread::spawn(move || {
        std::thread::sleep(Duration::from_secs(8));
        loop {
            let due = {
                let state = app.state::<Db>();
                let guard = state.0.lock();
                match guard {
                    Ok(conn) => tasks::due_reminders(&conn).unwrap_or_default(),
                    Err(_) => Vec::new(),
                }
            };

            for (id, title) in due {
                let shown = app
                    .notification()
                    .builder()
                    .title("果子待办")
                    .body(format!("该做：{title}"))
                    .show();

                match shown {
                    Ok(()) => {
                        {
                            let state = app.state::<Db>();
                            let guard = state.0.lock();
                            if let Ok(conn) = guard {
                                if let Err(err) = tasks::mark_reminded(&conn, &id) {
                                    log(format!("写回提醒标记失败: {err}"));
                                }
                            }
                        }
                        let _ = app.emit(
                            "reminder:fire",
                            serde_json::json!({ "id": id, "title": title }),
                        );
                    }
                    Err(err) => {
                        // 不标记，30 秒后重试；用户可能在专注助手/通知设置里临时关掉了通知
                        log(format!("发送提醒通知失败（将重试）: {err}"));
                    }
                }
            }

            std::thread::sleep(Duration::from_secs(30));
        }
    });
}
