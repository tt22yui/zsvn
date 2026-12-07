//! zsvn 应用入口：只做装配。
//!
//! 模块声明 + 日志初始化 + 平台补丁 + 命令注册 + `run()`，业务一律不在这个文件里。

mod contract;
mod modules;
mod platform;
mod svn;

use tauri::Manager;

/// 前端画完两帧后会自己 show；这里兜底 1.5s 再亮一次，避免脚本失败时永远黑窗。
fn show_fallback(app: &tauri::AppHandle) {
    let handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(1500));
        if let Some(window) = handle.get_webview_window("main") {
            let _ = window.show();
            let _ = window.set_focus();
        }
    });
}

pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            modules::logging::init(app.handle());
            if let Some(window) = app.get_webview_window("main") {
                platform::install(&window);
            }
            show_fallback(app.handle());
            Ok(())
        });

    if let Err(err) = modules::register(builder).run(tauri::generate_context!()) {
        // 启动失败不再 panic：写一行日志，让用户至少能找到线索。
        crate::log_error!("boot", "应用退出: {err}");
    }
}
