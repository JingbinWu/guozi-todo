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
pub fn create_task(db: State<Db>, draft: TaskDraft) -> Res<Task> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    tasks::create(&conn, &draft).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_task(db: State<Db>, id: String, patch: Json) -> Res<Task> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    tasks::update(&conn, &id, &patch).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn toggle_task(db: State<Db>, id: String, done: bool) -> Res<Task> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    tasks::toggle(&conn, &id, done).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_task(db: State<Db>, id: String) -> Res<()> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    tasks::soft_delete(&conn, &id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn restore_task(db: State<Db>, id: String) -> Res<()> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    tasks::restore(&conn, &id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn reorder_task(db: State<Db>, id: String, before_id: Option<String>) -> Res<()> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    tasks::reorder(&conn, &id, before_id.as_deref()).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_lists(db: State<Db>) -> Res<Vec<TaskList>> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    lists::list(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_list(db: State<Db>, name: String, color: String) -> Res<TaskList> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    lists::create(&conn, &name, &color).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_list(db: State<Db>, id: String, patch: Json) -> Res<TaskList> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    lists::update(&conn, &id, &patch).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_list(db: State<Db>, id: String) -> Res<()> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    lists::delete(&conn, &id).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_tags(db: State<Db>) -> Res<Vec<Tag>> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    tags::list(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_tag(db: State<Db>, name: String) -> Res<Tag> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    tags::create(&conn, &name).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_tag(db: State<Db>, id: String) -> Res<()> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    tags::delete(&conn, &id).map_err(|e| e.to_string())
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
        "轻待办-导出-{}.json",
        chrono::Local::now().format("%Y%m%d-%H%M")
    );
    let path = desktop.join(filename);
    std::fs::write(&path, json).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}
