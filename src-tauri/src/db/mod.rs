pub mod lists;
pub mod migrations;
pub mod settings;
pub mod tags;
pub mod tasks;

use rusqlite::Connection;
use std::path::Path;
use std::sync::Mutex;

pub struct Db(pub Mutex<Connection>);

pub fn open(path: &Path) -> rusqlite::Result<Connection> {
    let conn = Connection::open(path)?;
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "synchronous", "NORMAL")?;
    conn.pragma_update(None, "foreign_keys", "ON")?;
    conn.busy_timeout(std::time::Duration::from_secs(3))?;
    migrations::run(&conn)?;
    Ok(conn)
}

/// 每天首次启动做一次快照备份，保留最近 7 份
pub fn backup(conn: &Connection, dir: &Path) -> rusqlite::Result<()> {
    std::fs::create_dir_all(dir).ok();
    let stamp = chrono::Local::now().format("%Y%m%d").to_string();
    let target = dir.join(format!("qingdaiban-{stamp}.db"));
    if target.exists() {
        return Ok(());
    }
    conn.execute("VACUUM INTO ?1", [target.to_string_lossy().to_string()])?;

    if let Ok(entries) = std::fs::read_dir(dir) {
        let mut files: Vec<_> = entries
            .flatten()
            .filter(|e| e.path().extension().map(|x| x == "db").unwrap_or(false))
            .collect();
        files.sort_by_key(|e| e.metadata().and_then(|m| m.modified()).ok());
        while files.len() > 7 {
            if let Some(old) = files.first() {
                std::fs::remove_file(old.path()).ok();
                files.remove(0);
            } else {
                break;
            }
        }
    }
    Ok(())
}
