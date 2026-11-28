use rusqlite::{params, Connection, Row};
use serde_json::Value as Json;
use uuid::Uuid;

use crate::models::TaskList;

const COLS: &str = "id, name, color, sort_order, created_at";

fn map_row(row: &Row) -> rusqlite::Result<TaskList> {
    Ok(TaskList {
        id: row.get(0)?,
        name: row.get(1)?,
        color: row.get(2)?,
        sort_order: row.get(3)?,
        created_at: row.get(4)?,
    })
}

pub fn list(conn: &Connection) -> rusqlite::Result<Vec<TaskList>> {
    let sql = format!("SELECT {COLS} FROM lists ORDER BY sort_order ASC");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], map_row)?;
    rows.collect()
}

pub fn get(conn: &Connection, id: &str) -> rusqlite::Result<TaskList> {
    let sql = format!("SELECT {COLS} FROM lists WHERE id = ?1");
    conn.query_row(&sql, params![id], map_row)
}

pub fn create(conn: &Connection, name: &str, color: &str) -> rusqlite::Result<TaskList> {
    let id = Uuid::new_v4().to_string();
    let order: f64 = conn.query_row(
        "SELECT IFNULL(MAX(sort_order), 0) FROM lists",
        [],
        |row| row.get(0),
    )?;
    conn.execute(
        "INSERT INTO lists (id, name, color, sort_order, created_at) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![id, name.trim(), color, order + 1024.0, chrono::Utc::now().to_rfc3339()],
    )?;
    get(conn, &id)
}

pub fn update(conn: &Connection, id: &str, patch: &Json) -> rusqlite::Result<TaskList> {
    if let Some(name) = patch.get("name").and_then(|v| v.as_str()) {
        conn.execute(
            "UPDATE lists SET name = ?1 WHERE id = ?2",
            params![name.trim(), id],
        )?;
    }
    if let Some(color) = patch.get("color").and_then(|v| v.as_str()) {
        conn.execute(
            "UPDATE lists SET color = ?1 WHERE id = ?2",
            params![color, id],
        )?;
    }
    get(conn, id)
}

pub fn delete(conn: &Connection, id: &str) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM lists WHERE id = ?1", params![id])?;
    Ok(())
}
