use rusqlite::{params, Connection};
use serde::Deserialize;
use serde_json::Value as Json;

use crate::models::{Settings, Tag, Task, TaskList};

/// 导入文件的结构，与 `export` 输出一一对应；兼容旧版「轻待办」导出的 app 字段。
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Payload {
    #[serde(default)]
    app: Option<String>,
    #[serde(default)]
    version: Option<i64>,
    #[serde(default)]
    lists: Vec<TaskList>,
    #[serde(default)]
    tags: Vec<Tag>,
    #[serde(default)]
    tasks: Vec<Task>,
    #[serde(default)]
    settings: Option<Settings>,
}

fn bad_format(message: impl Into<String>) -> rusqlite::Error {
    rusqlite::Error::InvalidParameterName(message.into())
}

/// 导出全部数据：清单、标签、所有未删除任务（含已完成）、设置。
pub fn export(conn: &Connection) -> rusqlite::Result<String> {
    let tasks = crate::db::tasks::list_all(conn)?;
    let lists = crate::db::lists::list(conn)?;
    let tags = crate::db::tags::list(conn)?;
    let settings = crate::db::settings::load(conn)?;

    let payload = serde_json::json!({
        "app": "guozi",
        "version": 2,
        "exportedAt": chrono::Utc::now().to_rfc3339(),
        "lists": lists,
        "tags": tags,
        "tasks": tasks,
        "settings": settings,
    });
    Ok(serde_json::to_string_pretty(&payload).unwrap_or_default())
}

fn list_exists(conn: &Connection, id: &str) -> rusqlite::Result<bool> {
    conn.query_row("SELECT 1 FROM lists WHERE id = ?1", params![id], |_| Ok(()))
        .map(|()| true)
        .or_else(|err| match err {
            rusqlite::Error::QueryReturnedNoRows => Ok(false),
            other => Err(other),
        })
}

/// 用导出文件整体替换现有数据（事务内完成，失败则原样保留）。
/// 返回导入的任务数量。
pub fn import(conn: &mut Connection, raw: &str) -> rusqlite::Result<usize> {
    let payload: Payload = serde_json::from_str(raw)
        .map_err(|err| bad_format(format!("文件不是有效的 JSON：{err}")))?;

    if let Some(app) = payload.app.as_deref() {
        if app != "guozi" && app != "qingdaiban" {
            return Err(bad_format("这不是果子待办的导出文件"));
        }
    }
    if let Some(version) = payload.version {
        if version > 2 {
            return Err(bad_format(format!(
                "导出文件版本过新（v{version}），请升级应用后再导入"
            )));
        }
    }

    let tx = conn.transaction()?;
    tx.execute("DELETE FROM task_tags", [])?;
    tx.execute("DELETE FROM tasks", [])?;
    tx.execute("DELETE FROM tags", [])?;
    tx.execute("DELETE FROM lists", [])?;

    for list in &payload.lists {
        tx.execute(
            "INSERT OR REPLACE INTO lists (id, name, color, sort_order, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![list.id, list.name, list.color, list.sort_order, list.created_at],
        )?;
    }

    for tag in &payload.tags {
        tx.execute(
            "INSERT OR REPLACE INTO tags (id, name, created_at) VALUES (?1, ?2, ?3)",
            params![tag.id, tag.name, tag.created_at],
        )?;
    }

    let mut imported = 0usize;
    for task in &payload.tasks {
        if task.title.trim().is_empty() {
            continue;
        }
        // 旧文件可能缺少清单，避免外键失败
        let list_id = match task.list_id.as_deref() {
            Some(id) if list_exists(&tx, id)? => Some(id.to_string()),
            _ => None,
        };
        tx.execute(
            "INSERT OR REPLACE INTO tasks
               (id, title, note, list_id, due_date, remind_at, priority, status,
                sort_order, created_at, updated_at, completed_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)",
            params![
                task.id,
                task.title.trim(),
                task.note,
                list_id,
                task.due_date,
                task.remind_at,
                task.priority,
                task.status,
                task.sort_order,
                task.created_at,
                task.updated_at,
                task.completed_at,
            ],
        )?;
        for tag_id in &task.tag_ids {
            tx.execute(
                "INSERT OR IGNORE INTO task_tags (task_id, tag_id)
                 SELECT ?1, id FROM tags WHERE id = ?2",
                params![task.id, tag_id],
            )?;
        }
        imported += 1;
    }

    if let Some(settings) = &payload.settings {
        let patch: Json = serde_json::to_value(settings)
            .map_err(|err| bad_format(format!("设置数据无效：{err}")))?;
        crate::db::settings::save(&tx, &patch)?;
    }

    tx.commit()?;
    Ok(imported)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{lists, migrations, tags, tasks};
    use crate::models::TaskDraft;

    fn setup() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        conn.pragma_update(None, "foreign_keys", "ON").unwrap();
        migrations::run(&conn).unwrap();
        conn
    }

    fn draft(title: &str) -> TaskDraft {
        TaskDraft {
            title: title.to_string(),
            note: None,
            due_date: None,
            remind_at: None,
            priority: None,
            list_id: None,
            tag_ids: None,
        }
    }

    #[test]
    fn export_includes_completed_tasks_and_settings() {
        let conn = setup();
        let work = lists::create(&conn, "工作", "#4C9F8A").unwrap();
        let tag = tags::create(&conn, "重要").unwrap();
        let mut d = draft("写周报");
        d.list_id = Some(work.id.clone());
        d.tag_ids = Some(vec![tag.id.clone()]);
        let task = tasks::create(&conn, &d).unwrap();
        tasks::toggle(&conn, &task.id, true).unwrap();
        crate::db::settings::save(&conn, &serde_json::json!({ "theme": "dark" })).unwrap();

        let json = export(&conn).unwrap();
        let value: Json = serde_json::from_str(&json).unwrap();
        assert_eq!(value["app"], "guozi");
        assert_eq!(value["settings"]["theme"], "dark");
        let exported = value["tasks"].as_array().unwrap();
        assert_eq!(exported.len(), 1);
        assert_eq!(exported[0]["status"], 1);
        assert_eq!(exported[0]["tagIds"][0], tag.id.as_str());
    }

    #[test]
    fn import_replaces_data_and_is_parseable() {
        let mut conn = setup();
        let work = lists::create(&conn, "工作", "#4C9F8A").unwrap();
        let tag = tags::create(&conn, "重要").unwrap();
        let mut d = draft("整理进度");
        d.list_id = Some(work.id.clone());
        d.tag_ids = Some(vec![tag.id.clone()]);
        let task = tasks::create(&conn, &d).unwrap();
        tasks::toggle(&conn, &task.id, true).unwrap();
        let json = export(&conn).unwrap();

        // 再写入一条，导入后应被整体替换
        tasks::create(&conn, &draft("多余任务")).unwrap();
        assert_eq!(tasks::list_all(&conn).unwrap().len(), 2);

        let count = import(&mut conn, &json).unwrap();
        assert_eq!(count, 1);
        let restored = tasks::list_all(&conn).unwrap();
        assert_eq!(restored.len(), 1);
        assert_eq!(restored[0].title, "整理进度");
        assert_eq!(restored[0].status, 1);
        assert_eq!(restored[0].tag_ids, vec![tag.id.clone()]);
        assert_eq!(lists::list(&conn).unwrap().len(), 1);
    }

    #[test]
    fn import_rejects_foreign_file() {
        let mut conn = setup();
        let err = import(&mut conn, r#"{"app":"other","tasks":[]}"#).unwrap_err();
        assert!(err.to_string().contains("不是果子待办"));
    }

    #[test]
    fn import_tolerates_missing_list() {
        let mut conn = setup();
        let json = r#"{
          "app": "guozi",
          "version": 1,
          "lists": [],
          "tags": [],
          "tasks": [{
            "id": "t1", "title": "孤立任务", "note": null, "listId": "missing",
            "dueDate": null, "remindAt": null, "priority": 0, "status": 0,
            "sortOrder": 1024, "createdAt": "2026-01-01T00:00:00Z",
            "updatedAt": "2026-01-01T00:00:00Z", "completedAt": null, "tagIds": []
          }]
        }"#;
        import(&mut conn, json).unwrap();
        let all = tasks::list_all(&conn).unwrap();
        assert_eq!(all.len(), 1);
        assert!(all[0].list_id.is_none());
    }
}
