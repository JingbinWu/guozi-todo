mod cmd;
mod debug;
mod desktop;
mod db;
mod models;
mod quick;
mod reminder;
mod tray;

use std::sync::Mutex;
use tauri::{AppHandle, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent};

fn close_to_tray(app: &AppHandle) -> bool {
    let state = app.state::<db::Db>();
    let value = match state.0.lock() {
        Ok(conn) => db::settings::load(&conn)
            .map(|settings| settings.close_to_tray)
            .unwrap_or(true),
        Err(_) => true,
    };
    value
}

/// 把旧版「轻待办」的数据库搬到新位置：连 -wal 一起复制，避免丢失未 checkpoint 的数据
fn migrate_legacy_db(handle: &AppHandle, target: &std::path::Path) {
    if target.exists() {
        return;
    }
    let Ok(roaming) = handle.path().data_dir() else {
        return;
    };
    let legacy = roaming
        .join("com.qingdaiban.app")
        .join("qingdaiban.db");
    if !legacy.exists() {
        return;
    }
    if std::fs::copy(&legacy, target).is_err() {
        return;
    }
    for suffix in ["-wal", "-shm"] {
        let src = std::path::PathBuf::from(format!("{}{}", legacy.display(), suffix));
        if src.exists() {
            let dst = std::path::PathBuf::from(format!("{}{}", target.display(), suffix));
            let _ = std::fs::copy(src, dst);
        }
    }
    debug::log("migrated legacy database");
}

/// 主窗口必须在 `manage(db::Db)` 之后再创建。
/// 若放在 tauri.conf.json 里，WebView 会先加载页面并调用命令，
/// 生产包加载很快时就会抢在 setup 的数据库初始化之前，报 “state not managed for field `db`”。
fn create_main_window(app: &AppHandle) -> tauri::Result<()> {
    WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .title("果子待办")
        .inner_size(420.0, 680.0)
        .min_inner_size(360.0, 480.0)
        .center()
        .decorations(false)
        .transparent(true)
        .resizable(true)
        .shadow(false)
        .build()?;
    Ok(())
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            tray::show_main(app);
        }))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .setup(|app| {
            let handle = app.handle().clone();

            let data_dir = handle.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let db_path = data_dir.join("guozi.db");

            // 兼容旧版本（轻待办）的数据：首次运行且新库不存在时复制一份
            migrate_legacy_db(&handle, &db_path);

            let conn = db::open(&db_path)?;

            let _ = db::backup(&conn, &data_dir.join("backups"));
            let _ = db::tasks::purge_old(&conn);

            app.manage(db::Db(Mutex::new(conn)));
            // 先让主窗口在数据库就绪后再加载页面，避免生产包启动瞬间的竞态
            create_main_window(&handle)?;
            tray::create(&handle)?;
            quick::register_hotkey(&handle);
            reminder::spawn(handle.clone());
            db::spawn_backup(handle.clone());

            // 按设置恢复桌面磁贴
            let settings = {
                let state = handle.state::<db::Db>();
                let loaded = match state.0.lock() {
                    Ok(conn) => db::settings::load(&conn).unwrap_or_default(),
                    Err(_) => models::Settings::default(),
                };
                loaded
            };
            desktop::apply(&handle, &settings);
            debug::log(format!("app started, data dir = {}", data_dir.display()));

            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::CloseRequested { api, .. } => match window.label() {
                "main" => {
                    if close_to_tray(window.app_handle()) {
                        api.prevent_close();
                        let _ = window.hide();
                    } else {
                        window.app_handle().exit(0);
                    }
                }
                "quick" => {
                    api.prevent_close();
                    let _ = window.hide();
                }
                _ => {}
            },
            WindowEvent::Focused(false) => {
                if window.label() == "quick" {
                    quick::on_blur(window);
                }
            }
            WindowEvent::Moved(position) => {
                if window.label() == "desktop" {
                    desktop::save_position(window.app_handle(), position.x, position.y);
                }
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            cmd::list_tasks,
            cmd::get_counts,
            cmd::create_task,
            cmd::update_task,
            cmd::toggle_task,
            cmd::delete_task,
            cmd::restore_task,
            cmd::delete_tasks,
            cmd::restore_tasks,
            cmd::reorder_task,
            cmd::list_lists,
            cmd::create_list,
            cmd::update_list,
            cmd::delete_list,
            cmd::list_tags,
            cmd::create_tag,
            cmd::update_tag,
            cmd::delete_tag,
            cmd::get_settings,
            cmd::set_settings,
            cmd::set_shortcut,
            cmd::show_quick,
            cmd::resize_desktop,
            cmd::open_main,
            cmd::close_main,
            cmd::reset_tile_position,
            cmd::export_to_file,
            cmd::import_all
        ])
        .run(tauri::generate_context!())
        .expect("启动果子待办失败");
}
