use std::io::Write;

/// 单个日志文件的上限，超过后滚动成 `debug.log.1`（只保留一份历史）。
const MAX_LOG_BYTES: u64 = 512 * 1024;

/// 轻量诊断日志：写入应用数据目录下的 debug.log。
/// 发布版没有控制台，排查全局快捷键与窗口显隐时靠它。
pub fn log(message: impl AsRef<str>) {
    let dir = match std::env::var_os("APPDATA") {
        Some(base) => std::path::PathBuf::from(base).join("com.guozi.todo"),
        None => std::env::temp_dir(),
    };
    let _ = std::fs::create_dir_all(&dir);
    let path = dir.join("debug.log");

    if let Ok(metadata) = std::fs::metadata(&path) {
        if metadata.len() > MAX_LOG_BYTES {
            let _ = std::fs::rename(&path, dir.join("debug.log.1"));
        }
    }

    if let Ok(mut file) = std::fs::OpenOptions::new()
        .create(true)
        .append(true)
        .open(&path)
    {
        let _ = writeln!(
            file,
            "[{}] {}",
            chrono::Local::now().format("%Y-%m-%d %H:%M:%S%.3f"),
            message.as_ref()
        );
    }
}
