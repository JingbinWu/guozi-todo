/// 轻量诊断日志：写入应用数据目录下的 debug.log
/// 发布版没有控制台，排查全局快捷键与窗口显隐时靠它；
/// 详细日志只在设置 QINGDAIBAN_DEBUG=1 时记录，启动标记始终记录。
pub fn log(message: impl AsRef<str>) {
    let dir = match std::env::var_os("APPDATA") {
        Some(base) => std::path::PathBuf::from(base).join("com.guozi.todo"),
        None => std::env::temp_dir(),
    };
    let _ = std::fs::create_dir_all(&dir);
    let path = dir.join("debug.log");

    use std::io::Write;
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

pub fn enabled() -> bool {
    std::env::var_os("QINGDAIBAN_DEBUG").is_some()
}
