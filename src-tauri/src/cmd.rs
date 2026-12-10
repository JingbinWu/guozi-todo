use serde_json::Value as Json;
use tauri::{Emitter, Manager, State};

use crate::db::{lists, settings, tags, tasks, Db};
use crate::models::{Counts, Settings, Tag, Task, TaskDraft, TaskFilter, TaskList};

type Res<T> = Result<T, String>;

#[tauri::command]
pub fn list_tasks(db: State<Db>, filter: TaskFilter) -> Res<Vec<Task>> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    tasks::list(&conn, &filter).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_counts(db: State<Db>) -> Res<Counts> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    tasks::counts(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_task(app: tauri::AppHandle, db: State<Db>, draft: TaskDraft) -> Res<Task> {
    let result = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        tasks::create(&conn, &draft).map_err(|e| e.to_string())?
    };
    // 数据落盘后再通知，避免其他窗口刷新到旧数据。
    let _ = app.emit("tasks:changed", ());
    Ok(result)
}

#[tauri::command]
pub fn update_task(app: tauri::AppHandle, db: State<Db>, id: String, patch: Json) -> Res<Task> {
    let result = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        tasks::update(&conn, &id, &patch).map_err(|e| e.to_string())?
    };
    let _ = app.emit("tasks:changed", ());
    Ok(result)
}

#[tauri::command]
pub fn toggle_task(app: tauri::AppHandle, db: State<Db>, id: String, done: bool) -> Res<Task> {
    let result = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        tasks::toggle(&conn, &id, done).map_err(|e| e.to_string())?
    };
    let _ = app.emit("tasks:changed", ());
    Ok(result)
}

#[tauri::command]
pub fn delete_task(app: tauri::AppHandle, db: State<Db>, id: String) -> Res<()> {
    let result = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        tasks::soft_delete(&conn, &id).map_err(|e| e.to_string())?
    };
    let _ = app.emit("tasks:changed", ());
    Ok(result)
}

#[tauri::command]
pub fn restore_task(app: tauri::AppHandle, db: State<Db>, id: String) -> Res<()> {
    let result = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        tasks::restore(&conn, &id).map_err(|e| e.to_string())?
    };
    let _ = app.emit("tasks:changed", ());
    Ok(result)
}

/// 批量操作只接受界面确认过的 ID，不扩大到其他清单或筛选结果。
#[tauri::command]
pub fn delete_tasks(app: tauri::AppHandle, db: State<Db>, ids: Vec<String>) -> Res<Vec<String>> {
    let deleted = {
        let mut conn = db.0.lock().map_err(|e| e.to_string())?;
        tasks::soft_delete_many(&mut conn, &ids).map_err(|e| e.to_string())?
    };
    let _ = app.emit("tasks:changed", ());
    Ok(deleted)
}

#[tauri::command]
pub fn restore_tasks(app: tauri::AppHandle, db: State<Db>, ids: Vec<String>) -> Res<()> {
    {
        let mut conn = db.0.lock().map_err(|e| e.to_string())?;
        tasks::restore_many(&mut conn, &ids).map_err(|e| e.to_string())?;
    }
    let _ = app.emit("tasks:changed", ());
    Ok(())
}

#[tauri::command]
pub fn reorder_task(app: tauri::AppHandle, db: State<Db>, id: String, before_id: Option<String>) -> Res<()> {
    let result = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        tasks::reorder(&conn, &id, before_id.as_deref()).map_err(|e| e.to_string())?
    };
    let _ = app.emit("tasks:changed", ());
    Ok(result)
}

#[tauri::command]
pub fn list_lists(db: State<Db>) -> Res<Vec<TaskList>> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    lists::list(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_list(app: tauri::AppHandle, db: State<Db>, name: String, color: String) -> Res<TaskList> {
    let result = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        lists::create(&conn, &name, &color).map_err(|e| e.to_string())?
    };
    let _ = app.emit("tasks:changed", ());
    Ok(result)
}

#[tauri::command]
pub fn update_list(app: tauri::AppHandle, db: State<Db>, id: String, patch: Json) -> Res<TaskList> {
    let result = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        lists::update(&conn, &id, &patch).map_err(|e| e.to_string())?
    };
    let _ = app.emit("tasks:changed", ());
    Ok(result)
}

#[tauri::command]
pub fn delete_list(app: tauri::AppHandle, db: State<Db>, id: String) -> Res<()> {
    let result = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        lists::delete(&conn, &id).map_err(|e| e.to_string())?
    };
    let _ = app.emit("tasks:changed", ());
    Ok(result)
}

#[tauri::command]
pub fn list_tags(db: State<Db>) -> Res<Vec<Tag>> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    tags::list(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_tag(app: tauri::AppHandle, db: State<Db>, name: String) -> Res<Tag> {
    let result = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        tags::create(&conn, &name).map_err(|e| e.to_string())?
    };
    let _ = app.emit("tasks:changed", ());
    Ok(result)
}

#[tauri::command]
pub fn delete_tag(app: tauri::AppHandle, db: State<Db>, id: String) -> Res<()> {
    let result = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        tags::delete(&conn, &id).map_err(|e| e.to_string())?
    };
    let _ = app.emit("tasks:changed", ());
    Ok(result)
}

#[tauri::command]
pub fn get_settings(db: State<Db>) -> Res<Settings> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    settings::load(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_settings(app: tauri::AppHandle, db: State<Db>, patch: Json) -> Res<Settings> {
    let settings = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        settings::save(&conn, &patch).map_err(|e| e.to_string())?
    };
    crate::desktop::apply(&app, &settings);
    let _ = app.emit("settings:changed", ());
    Ok(settings)
}

/// 磁贴窗口按内容自适应大小（CSS 像素）
#[tauri::command]
pub fn resize_desktop(app: tauri::AppHandle, width: f64, height: f64) -> Res<()> {
    if let Some(window) = app.get_webview_window("desktop") {
        let width = width.clamp(220.0, 900.0);
        let height = height.clamp(120.0, 900.0);
        let _ = window.set_size(tauri::LogicalSize::new(width, height));
    }
    Ok(())
}

/// 磁贴双击时打开主窗口
#[tauri::command]
pub fn open_main(app: tauri::AppHandle) {
    crate::tray::show_main(&app);
}

/// 磁贴回到默认位置
#[tauri::command]
pub fn reset_tile_position(app: tauri::AppHandle, db: State<Db>) -> Res<Settings> {
    let settings = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        settings::save(&conn, &serde_json::json!({ "tileX": null, "tileY": null }))
            .map_err(|e| e.to_string())?
    };
    crate::desktop::apply(&app, &settings);
    let _ = app.emit("settings:changed", ());
    Ok(settings)
}

#[tauri::command]
pub fn export_all(db: State<Db>) -> Res<String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    tasks::export_json(&conn).map_err(|e| e.to_string())
}

/// 供托盘与调试使用：直接呼出快速记录浮窗
#[tauri::command]
pub fn show_quick(app: tauri::AppHandle) {
    crate::quick::show(&app);
}

#[tauri::command]
pub fn export_to_file(app: tauri::AppHandle, db: State<Db>) -> Res<String> {
    let json = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        tasks::export_json(&conn).map_err(|e| e.to_string())?
    };
    let desktop = app
        .path()
        .desktop_dir()
        .map_err(|e| format!("找不到桌面目录: {e}"))?;
    let filename = format!(
        "果子待办-导出-{}.json",
        chrono::Local::now().format("%Y%m%d-%H%M%S-%3f")
    );
    let path = desktop.join(filename);
    // 不覆盖已有导出，避免连续导出时误覆盖上一份备份。
    use std::io::Write;
    let mut file = std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&path)
        .map_err(|e| e.to_string())?;
    file.write_all(json.as_bytes()).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}
