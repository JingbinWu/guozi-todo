use serde_json::Value as Json;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::db::{io, lists, settings, tags, tasks, Db};
use crate::models::{Counts, Settings, Tag, Task, TaskDraft, TaskFilter, TaskList};

type Res<T> = Result<T, String>;

/// 任何写操作之后广播，让主窗口 / 快速记录 / 桌面磁贴保持同步。
fn tasks_changed(app: &AppHandle) {
    let _ = app.emit("tasks:changed", ());
}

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
pub fn create_task(app: AppHandle, db: State<Db>, draft: TaskDraft) -> Res<Task> {
    let task = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        tasks::create(&conn, &draft).map_err(|e| e.to_string())?
    };
    tasks_changed(&app);
    Ok(task)
}

#[tauri::command]
pub fn update_task(app: AppHandle, db: State<Db>, id: String, patch: Json) -> Res<Task> {
    let task = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        tasks::update(&conn, &id, &patch).map_err(|e| e.to_string())?
    };
    tasks_changed(&app);
    Ok(task)
}

#[tauri::command]
pub fn toggle_task(app: AppHandle, db: State<Db>, id: String, done: bool) -> Res<Task> {
    let task = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        tasks::toggle(&conn, &id, done).map_err(|e| e.to_string())?
    };
    tasks_changed(&app);
    Ok(task)
}

#[tauri::command]
pub fn delete_task(app: AppHandle, db: State<Db>, id: String) -> Res<()> {
    {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        tasks::soft_delete(&conn, &id).map_err(|e| e.to_string())?;
    }
    tasks_changed(&app);
    Ok(())
}

#[tauri::command]
pub fn restore_task(app: AppHandle, db: State<Db>, id: String) -> Res<()> {
    {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        tasks::restore(&conn, &id).map_err(|e| e.to_string())?;
    }
    tasks_changed(&app);
    Ok(())
}

/// 批量删除只处理确认时的任务快照，返回实际删除的 ID 供整批撤销。
#[tauri::command]
pub fn delete_tasks(app: AppHandle, db: State<Db>, ids: Vec<String>) -> Res<Vec<String>> {
    let deleted = {
        let mut conn = db.0.lock().map_err(|e| e.to_string())?;
        tasks::soft_delete_many(&mut conn, &ids).map_err(|e| e.to_string())?
    };
    tasks_changed(&app);
    Ok(deleted)
}

#[tauri::command]
pub fn restore_tasks(app: AppHandle, db: State<Db>, ids: Vec<String>) -> Res<()> {
    {
        let mut conn = db.0.lock().map_err(|e| e.to_string())?;
        tasks::restore_many(&mut conn, &ids).map_err(|e| e.to_string())?;
    }
    tasks_changed(&app);
    Ok(())
}

#[tauri::command]
pub fn reorder_task(app: AppHandle, db: State<Db>, id: String, before_id: Option<String>) -> Res<()> {
    {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        tasks::reorder(&conn, &id, before_id.as_deref()).map_err(|e| e.to_string())?;
    }
    tasks_changed(&app);
    Ok(())
}

#[tauri::command]
pub fn list_lists(db: State<Db>) -> Res<Vec<TaskList>> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    lists::list(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_list(app: AppHandle, db: State<Db>, name: String, color: String) -> Res<TaskList> {
    let list = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        lists::create(&conn, &name, &color).map_err(|e| e.to_string())?
    };
    tasks_changed(&app);
    Ok(list)
}

#[tauri::command]
pub fn update_list(app: AppHandle, db: State<Db>, id: String, patch: Json) -> Res<TaskList> {
    let list = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        lists::update(&conn, &id, &patch).map_err(|e| e.to_string())?
    };
    tasks_changed(&app);
    Ok(list)
}

#[tauri::command]
pub fn delete_list(app: AppHandle, db: State<Db>, id: String) -> Res<()> {
    {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        lists::delete(&conn, &id).map_err(|e| e.to_string())?;
    }
    tasks_changed(&app);
    Ok(())
}

#[tauri::command]
pub fn list_tags(db: State<Db>) -> Res<Vec<Tag>> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    tags::list(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_tag(app: AppHandle, db: State<Db>, name: String) -> Res<Tag> {
    let tag = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        tags::create(&conn, &name).map_err(|e| e.to_string())?
    };
    tasks_changed(&app);
    Ok(tag)
}

#[tauri::command]
pub fn update_tag(app: AppHandle, db: State<Db>, id: String, patch: Json) -> Res<Tag> {
    let tag = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        tags::update(&conn, &id, &patch).map_err(|e| e.to_string())?
    };
    tasks_changed(&app);
    Ok(tag)
}

#[tauri::command]
pub fn delete_tag(app: AppHandle, db: State<Db>, id: String) -> Res<()> {
    {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        tags::delete(&conn, &id).map_err(|e| e.to_string())?;
    }
    tasks_changed(&app);
    Ok(())
}

#[tauri::command]
pub fn get_settings(db: State<Db>) -> Res<Settings> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    settings::load(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_settings(app: AppHandle, db: State<Db>, patch: Json) -> Res<Settings> {
    let settings = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        settings::save(&conn, &patch).map_err(|e| e.to_string())?
    };
    crate::desktop::apply(&app, &settings);
    let _ = app.emit("settings:changed", ());
    Ok(settings)
}

/// 修改全局快捷键；被占用时自动降级，返回真实生效的设置。
#[tauri::command]
pub fn set_shortcut(app: AppHandle, db: State<Db>, shortcut: String) -> Res<Settings> {
    crate::quick::set_shortcut(&app, &shortcut)?;
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    settings::load(&conn).map_err(|e| e.to_string())
}

/// 磁贴窗口按内容自适应大小（CSS 像素）
#[tauri::command]
pub fn resize_desktop(app: AppHandle, width: f64, height: f64) -> Res<()> {
    if let Some(window) = app.get_webview_window("desktop") {
        let width = width.clamp(220.0, 900.0);
        let height = height.clamp(120.0, 900.0);
        let _ = window.set_size(tauri::LogicalSize::new(width, height));
    }
    Ok(())
}

/// 磁贴双击时打开主窗口
#[tauri::command]
pub fn open_main(app: AppHandle) {
    crate::tray::show_main(&app);
}

/// 关闭主窗口：设置「关闭到托盘」时隐藏，否则真正退出应用。
#[tauri::command]
pub fn close_main(app: AppHandle, db: State<Db>) -> Res<()> {
    let to_tray = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        settings::load(&conn).map(|s| s.close_to_tray).unwrap_or(true)
    };
    if to_tray {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.hide();
        }
    } else {
        app.exit(0);
    }
    Ok(())
}

/// 磁贴回到默认位置
#[tauri::command]
pub fn reset_tile_position(app: AppHandle, db: State<Db>) -> Res<Settings> {
    let settings = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        settings::save(&conn, &serde_json::json!({ "tileX": null, "tileY": null }))
            .map_err(|e| e.to_string())?
    };
    crate::desktop::apply(&app, &settings);
    let _ = app.emit("settings:changed", ());
    Ok(settings)
}

/// 供托盘与调试使用：直接呼出快速记录浮窗
#[tauri::command]
pub fn show_quick(app: AppHandle) {
    crate::quick::show(&app);
}

/// 导出全部数据（含已完成任务与设置）到桌面，返回文件路径。
#[tauri::command]
pub fn export_to_file(app: AppHandle, db: State<Db>) -> Res<String> {
    let json = {
        let conn = db.0.lock().map_err(|e| e.to_string())?;
        io::export(&conn).map_err(|e| e.to_string())?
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

/// 从导出文件整体还原数据。
#[tauri::command]
pub fn import_all(app: AppHandle, db: State<Db>, payload: String) -> Res<usize> {
    let (count, settings) = {
        let mut conn = db.0.lock().map_err(|e| e.to_string())?;
        let count = io::import(&mut conn, &payload).map_err(|e| e.to_string())?;
        let settings = settings::load(&conn).map_err(|e| e.to_string())?;
        (count, settings)
    };
    crate::desktop::apply(&app, &settings);
    tasks_changed(&app);
    let _ = app.emit("settings:changed", ());
    Ok(count)
}
