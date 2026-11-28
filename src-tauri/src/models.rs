use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub title: String,
    pub note: Option<String>,
    pub list_id: Option<String>,
    pub due_date: Option<String>,
    pub remind_at: Option<String>,
    pub priority: i64,
    pub status: i64,
    pub sort_order: f64,
    pub created_at: String,
    pub updated_at: String,
    pub completed_at: Option<String>,
    pub tag_ids: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskList {
    pub id: String,
    pub name: String,
    pub color: String,
    pub sort_order: f64,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Tag {
    pub id: String,
    pub name: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Settings {
    pub autostart: bool,
    pub always_on_top: bool,
    pub theme: String,
    pub close_to_tray: bool,
    pub shortcut: String,

    /// 强调色：mint / sky / violet / amber / coral
    pub accent: String,
    /// 界面密度：compact / normal / relaxed
    pub density: String,

    /// 桌面磁贴
    pub tile_enabled: bool,
    pub tile_columns: i64,
    /// today / all
    pub tile_source: String,
    /// desktop: 沉在桌面层；top: 总在最前
    pub tile_layer: String,
    pub tile_x: Option<i64>,
    pub tile_y: Option<i64>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            autostart: false,
            always_on_top: false,
            theme: "system".to_string(),
            close_to_tray: true,
            shortcut: "Alt+Space".to_string(),
            accent: "mint".to_string(),
            density: "normal".to_string(),
            tile_enabled: true,
            tile_columns: 2,
            tile_source: "today".to_string(),
            tile_layer: "desktop".to_string(),
            tile_x: None,
            tile_y: None,
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Counts {
    pub today: i64,
    pub done_today: i64,
    pub upcoming: i64,
    pub all: i64,
    pub done: i64,
    pub lists: HashMap<String, i64>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskFilter {
    pub view: String,
    pub list_id: Option<String>,
    pub tag_id: Option<String>,
    pub q: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskDraft {
    pub title: String,
    pub note: Option<String>,
    pub due_date: Option<String>,
    pub remind_at: Option<String>,
    pub priority: Option<i64>,
    pub list_id: Option<String>,
    pub tag_ids: Option<Vec<String>>,
}
