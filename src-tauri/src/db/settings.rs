use rusqlite::{params, Connection};
use serde_json::Value as Json;

use crate::models::Settings;

pub fn load(conn: &Connection) -> rusqlite::Result<Settings> {
    let mut settings = Settings::default();
    let mut stmt = conn.prepare("SELECT key, value FROM settings")?;
    let rows = stmt.query_map([], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
    })?;
    for row in rows {
        let (key, value) = row?;
        match key.as_str() {
            "autostart" => settings.autostart = value == "1",
            "alwaysOnTop" => settings.always_on_top = value == "1",
            "theme" => settings.theme = value,
            "closeToTray" => settings.close_to_tray = value == "1",
            "shortcut" => settings.shortcut = value,
            "accent" => settings.accent = value,
            "density" => settings.density = value,
            "tileEnabled" => settings.tile_enabled = value == "1",
            "tileColumns" => settings.tile_columns = value.parse().unwrap_or(2),
            "tileSource" => settings.tile_source = value,
            "tileLayer" => settings.tile_layer = value,
            "tileX" => settings.tile_x = value.parse().ok(),
            "tileY" => settings.tile_y = value.parse().ok(),
            _ => {}
        }
    }
    Ok(settings)
}

fn upsert(conn: &Connection, key: &str, value: &str) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT INTO settings (key, value) VALUES (?1, ?2)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![key, value],
    )?;
    Ok(())
}

pub fn save(conn: &Connection, patch: &Json) -> rusqlite::Result<Settings> {
    if let Some(v) = patch.get("autostart").and_then(|v| v.as_bool()) {
        upsert(conn, "autostart", if v { "1" } else { "0" })?;
    }
    if let Some(v) = patch.get("alwaysOnTop").and_then(|v| v.as_bool()) {
        upsert(conn, "alwaysOnTop", if v { "1" } else { "0" })?;
    }
    if let Some(v) = patch.get("closeToTray").and_then(|v| v.as_bool()) {
        upsert(conn, "closeToTray", if v { "1" } else { "0" })?;
    }
    if let Some(v) = patch.get("theme").and_then(|v| v.as_str()) {
        upsert(conn, "theme", v)?;
    }
    if let Some(v) = patch.get("shortcut").and_then(|v| v.as_str()) {
        upsert(conn, "shortcut", v)?;
    }
    if let Some(v) = patch.get("accent").and_then(|v| v.as_str()) {
        upsert(conn, "accent", v)?;
    }
    if let Some(v) = patch.get("density").and_then(|v| v.as_str()) {
        upsert(conn, "density", v)?;
    }
    if let Some(v) = patch.get("tileEnabled").and_then(|v| v.as_bool()) {
        upsert(conn, "tileEnabled", if v { "1" } else { "0" })?;
    }
    if let Some(v) = patch.get("tileColumns").and_then(|v| v.as_i64()) {
        upsert(conn, "tileColumns", &v.clamp(1, 6).to_string())?;
    }
    if let Some(v) = patch.get("tileLayer").and_then(|v| v.as_str()) {
        upsert(conn, "tileLayer", v)?;
    }
    if let Some(v) = patch.get("tileSource").and_then(|v| v.as_str()) {
        upsert(conn, "tileSource", v)?;
    }
    if let Some(v) = patch.get("tileX") {
        match v.as_i64() {
            Some(x) => upsert(conn, "tileX", &x.to_string())?,
            None => {
                conn.execute("DELETE FROM settings WHERE key = 'tileX'", [])?;
            }
        }
    }
    if let Some(v) = patch.get("tileY") {
        match v.as_i64() {
            Some(y) => upsert(conn, "tileY", &y.to_string())?,
            None => {
                conn.execute("DELETE FROM settings WHERE key = 'tileY'", [])?;
            }
        }
    }
    load(conn)
}
