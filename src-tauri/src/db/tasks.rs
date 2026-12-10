use chrono::{Local, Utc};
use rusqlite::types::Value;
use rusqlite::{params, params_from_iter, Connection, Row};
use serde_json::Value as Json;
use std::collections::HashMap;
use uuid::Uuid;

use crate::models::{Counts, Task, TaskDraft, TaskFilter};

const COLS: &str = "id, title, note, list_id, due_date, remind_at, priority, status, sort_order, created_at, updated_at, completed_at";

fn now() -> String {
    Utc::now().to_rfc3339()
}

fn today() -> String {
    Local::now().format("%Y-%m-%d").to_string()
}

fn map_row(row: &Row) -> rusqlite::Result<Task> {
    Ok(Task {
        id: row.get(0)?,
        title: row.get(1)?,
        note: row.get(2)?,
        list_id: row.get(3)?,
        due_date: row.get(4)?,
        remind_at: row.get(5)?,
        priority: row.get(6)?,
        status: row.get(7)?,
        sort_order: row.get(8)?,
        created_at: row.get(9)?,
        updated_at: row.get(10)?,
        completed_at: row.get(11)?,
        tag_ids: Vec::new(),
    })
}

fn opt_text(value: &Json) -> Value {
    match value {
        Json::Null => Value::Null,
        Json::String(s) if s.is_empty() => Value::Null,
        Json::String(s) => Value::Text(s.clone()),
        other => Value::Text(other.to_string()),
    }
}

fn attach_tags(conn: &Connection, tasks: &mut [Task]) -> rusqlite::Result<()> {
    let mut stmt = conn.prepare("SELECT task_id, tag_id FROM task_tags")?;
    let pairs = stmt.query_map([], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
    })?;
    let mut map: HashMap<String, Vec<String>> = HashMap::new();
    for pair in pairs {
        let (task_id, tag_id) = pair?;
        map.entry(task_id).or_default().push(tag_id);
    }
    for task in tasks.iter_mut() {
        if let Some(tags) = map.get(&task.id) {
            task.tag_ids = tags.clone();
        }
    }
    Ok(())
}

pub fn list(conn: &Connection, filter: &TaskFilter) -> rusqlite::Result<Vec<Task>> {
    let mut sql = format!("SELECT {COLS} FROM tasks WHERE deleted_at IS NULL");
    let mut values: Vec<Value> = Vec::new();
    let today_str = today();

    match filter.view.as_str() {
        "done" => sql.push_str(" AND status = 1"),
        "today" => {
            sql.push_str(" AND status = 0 AND (due_date IS NULL OR due_date <= ?)");
            values.push(Value::Text(today_str.clone()));
        }
        "upcoming" => {
            sql.push_str(" AND status = 0 AND due_date IS NOT NULL AND due_date > ?");
            values.push(Value::Text(today_str.clone()));
        }
        _ => sql.push_str(" AND status = 0"),
    }

    if let Some(list_id) = filter.list_id.as_ref().filter(|s| !s.is_empty()) {
        sql.push_str(" AND list_id = ?");
        values.push(Value::Text(list_id.clone()));
    }

    if let Some(tag_id) = filter.tag_id.as_ref().filter(|s| !s.is_empty()) {
        sql.push_str(" AND id IN (SELECT task_id FROM task_tags WHERE tag_id = ?)");
        values.push(Value::Text(tag_id.clone()));
    }

    if let Some(q) = filter.q.as_ref().map(|s| s.trim()).filter(|s| !s.is_empty()) {
        let like = format!("%{q}%");
        sql.push_str(" AND (title LIKE ? OR IFNULL(note, '') LIKE ?)");
        values.push(Value::Text(like.clone()));
        values.push(Value::Text(like));
    }

    if filter.view == "done" {
        sql.push_str(" ORDER BY completed_at DESC LIMIT 500");
    } else {
        sql.push_str(" ORDER BY (due_date IS NULL) ASC, due_date ASC, sort_order ASC");
    }

    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params_from_iter(values.iter()), map_row)?;
    let mut tasks: Vec<Task> = rows.collect::<rusqlite::Result<_>>()?;
    drop(stmt);
    attach_tags(conn, &mut tasks)?;
    Ok(tasks)
}

/// 导出用：所有未删除任务（含已完成），按创建时间升序。
pub fn list_all(conn: &Connection) -> rusqlite::Result<Vec<Task>> {
    let sql = format!("SELECT {COLS} FROM tasks WHERE deleted_at IS NULL ORDER BY created_at ASC");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], map_row)?;
    let mut tasks: Vec<Task> = rows.collect::<rusqlite::Result<_>>()?;
    drop(stmt);
    attach_tags(conn, &mut tasks)?;
    Ok(tasks)
}

pub fn get(conn: &Connection, id: &str) -> rusqlite::Result<Task> {
    let sql = format!("SELECT {COLS} FROM tasks WHERE id = ?1");
    let mut task = conn.query_row(&sql, params![id], map_row)?;
    let mut stmt = conn.prepare("SELECT tag_id FROM task_tags WHERE task_id = ?1")?;
    let tags = stmt.query_map(params![id], |row| row.get::<_, String>(0))?;
    task.tag_ids = tags.collect::<rusqlite::Result<_>>()?;
    Ok(task)
}

fn set_tags(conn: &Connection, task_id: &str, tags: &[String]) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM task_tags WHERE task_id = ?1", params![task_id])?;
    for tag_id in tags {
        conn.execute(
            "INSERT OR IGNORE INTO task_tags (task_id, tag_id) SELECT ?1, id FROM tags WHERE id = ?2",
            params![task_id, tag_id],
        )?;
    }
    Ok(())
}

pub fn create(conn: &Connection, draft: &TaskDraft) -> rusqlite::Result<Task> {
    // 任务和标签关系一起提交，避免标签写入失败后留下半条创建结果。
    let tx = conn.unchecked_transaction()?;
    let conn = &tx;
    let id = Uuid::new_v4().to_string();
    let ts = now();
    let order: f64 = conn.query_row(
        "SELECT IFNULL(MAX(sort_order), 0) FROM tasks WHERE status = 0 AND deleted_at IS NULL AND IFNULL(list_id, '') = IFNULL(?1, '')",
        params![draft.list_id],
        |row| row.get(0),
    )?;

    conn.execute(
        "INSERT INTO tasks (id, title, note, list_id, due_date, remind_at, priority, status, sort_order, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, ?8, ?9, ?9)",
        params![
            id,
            draft.title.trim(),
            draft.note,
            draft.list_id,
            draft.due_date,
            draft.remind_at,
            draft.priority.unwrap_or(0),
            order + 1024.0,
            ts
        ],
    )?;

    if let Some(tags) = &draft.tag_ids {
        set_tags(conn, &id, tags)?;
    }

    let task = get(conn, &id)?;
    tx.commit()?;
    Ok(task)
}

pub fn update(conn: &Connection, id: &str, patch: &Json) -> rusqlite::Result<Task> {
    // 字段修改和标签替换保持原子性，任一步失败都回滚。
    let tx = conn.unchecked_transaction()?;
    let conn = &tx;
    let mut sets: Vec<String> = Vec::new();
    let mut values: Vec<Value> = Vec::new();

    if let Some(v) = patch.get("title").and_then(|v| v.as_str()) {
        let title = v.trim();
        if !title.is_empty() {
            sets.push("title = ?".to_string());
            values.push(Value::Text(title.to_string()));
        }
    }
    if let Some(v) = patch.get("note") {
        sets.push("note = ?".to_string());
        values.push(opt_text(v));
    }
    if let Some(v) = patch.get("listId") {
        sets.push("list_id = ?".to_string());
        values.push(opt_text(v));
    }
    if let Some(v) = patch.get("dueDate") {
        sets.push("due_date = ?".to_string());
        values.push(opt_text(v));
    }
    if let Some(v) = patch.get("remindAt") {
        sets.push("remind_at = ?".to_string());
        values.push(opt_text(v));
        sets.push("reminded_at = NULL".to_string());
    }
    if let Some(v) = patch.get("priority").and_then(|v| v.as_i64()) {
        sets.push("priority = ?".to_string());
        values.push(Value::Integer(v));
    }

    sets.push("updated_at = ?".to_string());
    values.push(Value::Text(now()));
    values.push(Value::Text(id.to_string()));

    let sql = format!("UPDATE tasks SET {} WHERE id = ?", sets.join(", "));
    conn.execute(&sql, params_from_iter(values.iter()))?;

    if let Some(array) = patch.get("tagIds").and_then(|v| v.as_array()) {
        let tag_ids: Vec<String> = array
            .iter()
            .filter_map(|v| v.as_str().map(|s| s.to_string()))
            .collect();
        set_tags(conn, id, &tag_ids)?;
    }

    let task = get(conn, id)?;
    tx.commit()?;
    Ok(task)
}

pub fn toggle(conn: &Connection, id: &str, done: bool) -> rusqlite::Result<Task> {
    let ts = now();
    // completed_at 可以为 NULL，但 updated_at 是 NOT NULL，必须始终写时间戳
    conn.execute(
        "UPDATE tasks SET status = ?1, completed_at = ?2, updated_at = ?3 WHERE id = ?4",
        params![
            if done { 1 } else { 0 },
            if done { Some(ts.clone()) } else { None },
            ts,
            id
        ],
    )?;
    get(conn, id)
}

pub fn soft_delete(conn: &Connection, id: &str) -> rusqlite::Result<()> {
    conn.execute(
        "UPDATE tasks SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2",
        params![now(), id],
    )?;
    Ok(())
}

pub fn restore(conn: &Connection, id: &str) -> rusqlite::Result<()> {
    conn.execute(
        "UPDATE tasks SET deleted_at = NULL, updated_at = ?1 WHERE id = ?2",
        params![now(), id],
    )?;
    Ok(())
}

/// 只删除确认时的任务快照；整批提交，并返回本次实际删除的 ID 供撤销。
pub fn soft_delete_many(conn: &mut Connection, ids: &[String]) -> rusqlite::Result<Vec<String>> {
    let tx = conn.transaction()?;
    let ts = now();
    let mut deleted = Vec::new();
    for id in ids {
        let changed = tx.execute(
            "UPDATE tasks SET deleted_at = ?1, updated_at = ?1 WHERE id = ?2 AND deleted_at IS NULL",
            params![ts, id],
        )?;
        if changed > 0 {
            deleted.push(id.clone());
        }
    }
    tx.commit()?;
    Ok(deleted)
}

/// 批量撤销也使用事务，不恢复本次删除之外的任务。
pub fn restore_many(conn: &mut Connection, ids: &[String]) -> rusqlite::Result<()> {
    let tx = conn.transaction()?;
    for id in ids {
        restore(&tx, id)?;
    }
    tx.commit()?;
    Ok(())
}

pub fn purge_old(conn: &Connection) -> rusqlite::Result<usize> {
    conn.execute(
        "DELETE FROM tasks WHERE deleted_at IS NOT NULL AND deleted_at < datetime('now', '-30 days')",
        [],
    )
}

pub fn reorder(conn: &Connection, id: &str, before_id: Option<&str>) -> rusqlite::Result<()> {
    let (status, list_id): (i64, Option<String>) = conn.query_row(
        "SELECT status, list_id FROM tasks WHERE id = ?1",
        params![id],
        |row| Ok((row.get(0)?, row.get(1)?)),
    )?;

    let mut stmt = conn.prepare(
        "SELECT id, sort_order FROM tasks
         WHERE status = ?1 AND IFNULL(list_id, '') = IFNULL(?2, '') AND deleted_at IS NULL AND id <> ?3
         ORDER BY sort_order ASC",
    )?;
    let siblings: Vec<(String, f64)> = stmt
        .query_map(params![status, list_id, id], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, f64>(1)?))
        })?
        .collect::<rusqlite::Result<_>>()?;
    drop(stmt);

    let index = match before_id {
        Some(before) => siblings
            .iter()
            .position(|(sid, _)| sid == before)
            .unwrap_or(siblings.len()),
        None => siblings.len(),
    };

    let mut prev = if index > 0 { siblings[index - 1].1 } else { 0.0 };
    let mut next = if index < siblings.len() {
        siblings[index].1
    } else {
        prev + 2048.0
    };

    if (next - prev).abs() < 1e-6 {
        for (i, (sid, _)) in siblings.iter().enumerate() {
            let order = (i as f64 + 1.0) * 1024.0;
            conn.execute(
                "UPDATE tasks SET sort_order = ?1 WHERE id = ?2",
                params![order, sid],
            )?;
        }
        prev = index as f64 * 1024.0;
        next = (index as f64 + 1.0) * 1024.0;
    }

    conn.execute(
        "UPDATE tasks SET sort_order = ?1, updated_at = ?2 WHERE id = ?3",
        params![(prev + next) / 2.0, now(), id],
    )?;
    Ok(())
}

pub fn counts(conn: &Connection) -> rusqlite::Result<Counts> {
    let today_str = today();

    let today_count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL AND status = 0 AND (due_date IS NULL OR due_date <= ?1)",
        params![today_str],
        |row| row.get(0),
    )?;

    let done_today: i64 = conn.query_row(
        "SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL AND status = 1 AND date(completed_at, 'localtime') = ?1",
        params![today_str],
        |row| row.get(0),
    )?;

    let upcoming: i64 = conn.query_row(
        "SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL AND status = 0 AND due_date IS NOT NULL AND due_date > ?1",
        params![today_str],
        |row| row.get(0),
    )?;

    let all: i64 = conn.query_row(
        "SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL AND status = 0",
        [],
        |row| row.get(0),
    )?;

    let done: i64 = conn.query_row(
        "SELECT COUNT(*) FROM tasks WHERE deleted_at IS NULL AND status = 1",
        [],
        |row| row.get(0),
    )?;

    let mut lists: HashMap<String, i64> = HashMap::new();
    let mut stmt = conn.prepare(
        "SELECT IFNULL(list_id, ''), COUNT(*) FROM tasks WHERE deleted_at IS NULL AND status = 0 GROUP BY list_id",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok((row.get::<_, String>(0)?, row.get::<_, i64>(1)?))
    })?;
    for row in rows {
        let (key, value) = row?;
        lists.insert(key, value);
    }

    Ok(Counts {
        today: today_count,
        done_today,
        upcoming,
        all,
        done,
        lists,
    })
}

/// 取出到点且尚未提醒的任务（不写库）。
/// 是否标记为已提醒由调用方在“通知确实发出”之后决定，
/// 避免通知失败时提醒被永久吞掉。
pub fn due_reminders(conn: &Connection) -> rusqlite::Result<Vec<(String, String)>> {
    let ts = now();
    let mut stmt = conn.prepare(
        "SELECT id, title FROM tasks
         WHERE deleted_at IS NULL AND status = 0 AND remind_at IS NOT NULL
           AND reminded_at IS NULL AND remind_at <= ?1
         ORDER BY remind_at ASC LIMIT 5",
    )?;
    let rows: Vec<(String, String)> = stmt
        .query_map(params![ts], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })?
        .collect::<rusqlite::Result<_>>()?;
    drop(stmt);
    Ok(rows)
}

/// 通知成功后再落 reminded_at，保证提醒只触发一次且不会静默丢失。
pub fn mark_reminded(conn: &Connection, id: &str) -> rusqlite::Result<()> {
    conn.execute(
        "UPDATE tasks SET reminded_at = ?1 WHERE id = ?2",
        params![now(), id],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::{lists, migrations, tags};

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

    fn all(conn: &Connection) -> Vec<Task> {
        list(
            conn,
            &TaskFilter {
                view: "all".to_string(),
                list_id: None,
                tag_id: None,
                q: None,
            },
        )
        .unwrap()
    }

    #[test]
    fn creates_and_lists_tasks() {
        let conn = setup();
        create(&conn, &draft("写周报")).unwrap();
        create(&conn, &draft("买牛奶")).unwrap();
        let tasks = all(&conn);
        assert_eq!(tasks.len(), 2);
        assert_eq!(tasks[1].title, "买牛奶");
        assert!(tasks[1].sort_order > tasks[0].sort_order);
    }

    #[test]
    fn toggle_moves_task_between_views() {
        let conn = setup();
        let task = create(&conn, &draft("跑步")).unwrap();
        let done = toggle(&conn, &task.id, true).unwrap();
        assert_eq!(done.status, 1);
        assert!(done.completed_at.is_some());

        let active = all(&conn);
        assert!(active.is_empty());
        let finished = list(
            &conn,
            &TaskFilter {
                view: "done".to_string(),
                list_id: None,
                tag_id: None,
                q: None,
            },
        )
        .unwrap();
        assert_eq!(finished.len(), 1);
    }

    #[test]
    fn toggle_back_to_active_keeps_updated_at() {
        let conn = setup();
        let task = create(&conn, &draft("跑步")).unwrap();
        let done = toggle(&conn, &task.id, true).unwrap();
        assert_eq!(done.status, 1);
        assert!(done.completed_at.is_some());

        // 回归：取消完成时 updated_at 不能被写成 NULL（NOT NULL 约束）
        let back = toggle(&conn, &task.id, false).unwrap();
        assert_eq!(back.status, 0);
        assert!(back.completed_at.is_none());
        assert!(!back.updated_at.is_empty());

        let active = all(&conn);
        assert_eq!(active.len(), 1);
        assert_eq!(active[0].id, task.id);
    }

    #[test]
    fn soft_delete_and_restore() {
        let conn = setup();
        let task = create(&conn, &draft("倒垃圾")).unwrap();
        soft_delete(&conn, &task.id).unwrap();
        assert!(all(&conn).is_empty());
        restore(&conn, &task.id).unwrap();
        assert_eq!(all(&conn).len(), 1);
    }

    #[test]
    fn update_fields_including_null() {
        let conn = setup();
        let task = create(&conn, &draft("预约体检")).unwrap();
        let patch = serde_json::json!({ "title": "预约体检（上午）", "dueDate": "2026-12-01", "priority": 3 });
        let updated = update(&conn, &task.id, &patch).unwrap();
        assert_eq!(updated.title, "预约体检（上午）");
        assert_eq!(updated.due_date.as_deref(), Some("2026-12-01"));
        assert_eq!(updated.priority, 3);

        let cleared = update(&conn, &task.id, &serde_json::json!({ "dueDate": null })).unwrap();
        assert!(cleared.due_date.is_none());
    }

    #[test]
    fn reorder_uses_midpoint_between_neighbours() {
        let conn = setup();
        let a = create(&conn, &draft("一")).unwrap();
        let b = create(&conn, &draft("二")).unwrap();
        let c = create(&conn, &draft("三")).unwrap();

        reorder(&conn, &c.id, Some(&a.id)).unwrap();
        let tasks = all(&conn);
        let order: Vec<&str> = tasks.iter().map(|t| t.title.as_str()).collect();
        assert_eq!(order, vec!["三", "一", "二"]);
        assert!(b.sort_order > 0.0);
    }

    #[test]
    fn lists_and_tags_roundtrip() {
        let conn = setup();
        let work = lists::create(&conn, "工作", "#4C9F8A").unwrap();
        let tag = tags::create(&conn, "重要").unwrap();
        let again = tags::create(&conn, "重要").unwrap();
        assert_eq!(tag.id, again.id);

        let mut d = draft("整理进度");
        d.list_id = Some(work.id.clone());
        d.tag_ids = Some(vec![tag.id.clone()]);
        let task = create(&conn, &d).unwrap();
        assert_eq!(task.list_id.as_deref(), Some(work.id.as_str()));
        assert_eq!(task.tag_ids, vec![tag.id.clone()]);

        let filtered = list(
            &conn,
            &TaskFilter {
                view: "all".to_string(),
                list_id: None,
                tag_id: Some(tag.id.clone()),
                q: None,
            },
        )
        .unwrap();
        assert_eq!(filtered.len(), 1);

        lists::delete(&conn, &work.id).unwrap();
        let orphan = get(&conn, &task.id).unwrap();
        assert!(orphan.list_id.is_none());
    }

    #[test]
    fn counts_reflect_active_work() {
        let conn = setup();
        let a = create(&conn, &draft("A")).unwrap();
        create(&conn, &draft("B")).unwrap();
        toggle(&conn, &a.id, true).unwrap();

        let c = counts(&conn).unwrap();
        assert_eq!(c.all, 1);
        assert_eq!(c.done, 1);
        assert_eq!(c.done_today, 1);
        assert_eq!(c.today, 1);
    }

    #[test]
    fn reminders_are_marked_only_after_success() {
        let conn = setup();
        let mut d = draft("吃药");
        d.remind_at = Some("2020-01-01T00:00:00Z".to_string());
        let task = create(&conn, &d).unwrap();

        // 只查询、不标记：通知失败时可以下一轮重试
        let first = due_reminders(&conn).unwrap();
        assert_eq!(first.len(), 1);
        assert_eq!(first[0].0, task.id);
        let again = due_reminders(&conn).unwrap();
        assert_eq!(again.len(), 1);

        mark_reminded(&conn, &task.id).unwrap();
        assert!(due_reminders(&conn).unwrap().is_empty());
    }

    #[test]
    fn export_lists_every_undeleted_task() {
        let conn = setup();
        let done = create(&conn, &draft("已完成")).unwrap();
        toggle(&conn, &done.id, true).unwrap();
        create(&conn, &draft("未完成")).unwrap();
        let dead = create(&conn, &draft("已删除")).unwrap();
        soft_delete(&conn, &dead.id).unwrap();

        let all = list_all(&conn).unwrap();
        let mut titles: Vec<&str> = all.iter().map(|t| t.title.as_str()).collect();
        titles.sort();
        assert_eq!(titles, vec!["已完成", "未完成"]);
    }
}
