use rusqlite::{params, Connection, OptionalExtension, Row};
use uuid::Uuid;

use crate::models::Tag;

const COLS: &str = "id, name, created_at";

fn map_row(row: &Row) -> rusqlite::Result<Tag> {
    Ok(Tag {
        id: row.get(0)?,
        name: row.get(1)?,
        created_at: row.get(2)?,
    })
}

pub fn list(conn: &Connection) -> rusqlite::Result<Vec<Tag>> {
    let sql = format!("SELECT {COLS} FROM tags ORDER BY name COLLATE NOCASE ASC");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], map_row)?;
    rows.collect()
}

pub fn find_by_name(conn: &Connection, name: &str) -> rusqlite::Result<Option<Tag>> {
    let sql = format!("SELECT {COLS} FROM tags WHERE name = ?1");
    conn.query_row(&sql, params![name], map_row).optional()
}

pub fn get(conn: &Connection, id: &str) -> rusqlite::Result<Tag> {
    let sql = format!("SELECT {COLS} FROM tags WHERE id = ?1");
    conn.query_row(&sql, params![id], map_row)
}

pub fn create(conn: &Connection, name: &str) -> rusqlite::Result<Tag> {
    let name = name.trim().trim_start_matches('#').to_string();
    if let Some(existing) = find_by_name(conn, &name)? {
        return Ok(existing);
    }
    let id = Uuid::new_v4().to_string();
    conn.execute(
        "INSERT INTO tags (id, name, created_at) VALUES (?1, ?2, ?3)",
        params![id, name, chrono::Utc::now().to_rfc3339()],
    )?;
    get(conn, &id)
}

pub fn update(conn: &Connection, id: &str, patch: &serde_json::Value) -> rusqlite::Result<Tag> {
    if let Some(name) = patch.get("name").and_then(|v| v.as_str()) {
        let name = name.trim().trim_start_matches('#');
        if !name.is_empty() {
            conn.execute("UPDATE tags SET name = ?1 WHERE id = ?2", params![name, id])?;
        }
    }
    get(conn, id)
}

pub fn delete(conn: &Connection, id: &str) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM tags WHERE id = ?1", params![id])?;
    Ok(())
}
