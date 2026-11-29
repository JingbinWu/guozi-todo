use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager};

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "显示主窗口", true, None::<&str>)?;
    // 不写死组合键：快捷键可配置，写死会与真实注册的键不一致
    let quick = MenuItem::with_id(app, "quick", "快速记录", true, None::<&str>)?;
    let today = MenuItem::with_id(app, "today", "今天", true, None::<&str>)?;
    let tiles = MenuItem::with_id(app, "tiles", "显示/隐藏桌面磁贴", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit = MenuItem::with_id(app, "quit", "退出果子待办", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &quick, &today, &tiles, &separator, &quit])?;

    let mut builder = TrayIconBuilder::with_id("main-tray")
        .tooltip("果子待办")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => show_main(app),
            "quick" => crate::quick::show(app),
            "today" => {
                show_main(app);
                let _ = app.emit("view:today", ());
                let _ = app.emit("tasks:changed", ());
            }
            "tiles" => crate::desktop::toggle(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;
    Ok(())
}

pub fn show_main(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}
